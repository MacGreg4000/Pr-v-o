import { type Passkey, passkeyLoginSchema, passkeyRegisterSchema, passkeyStartSchema } from '@preveo/shared';
import {
  type AuthenticationResponseJSON, generateAuthenticationOptions, generateRegistrationOptions, type RegistrationResponseJSON, verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { and, desc, eq, gt, isNull, lt } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { Db, Tx } from '../db/client.ts';
import { passkeyChallenges, passkeys, users } from '../db/schema.ts';
import { requireSession, type Services } from '../lib/context.ts';
import { verifyPassword } from '../lib/crypto.ts';
import { AppError } from '../lib/errors.ts';
import type { Mail } from '../lib/mailer.ts';
import type { Throttle } from '../lib/throttle.ts';

const TIMEOUT = 5 * 60_000, MAX_KEYS = 10;
type Helpers = {
  throttle: Throttle; send: (mail: Mail) => void; deviceLabel: (ua?: string) => string;
  openSession: (req: FastifyRequest, reply: FastifyReply, userId: string, options: { shared: boolean; strong: boolean }) => Promise<void>;
};

export const forgetPasskeys = (tx: Db | Tx, userId: string) => tx.delete(passkeys).where(eq(passkeys.userId, userId));

/** Face ID, empreinte ou code de l'appareil. L'appareil et la personne sont vérifiés ensemble : aucun code à 6 chiffres en plus. */
export function passkeyRoutes(app: FastifyInstance, s: Services, { throttle, send, deviceLabel, openSession }: Helpers) {
  const { db, config } = s;
  const rpID = new URL(config.origin).hostname;
  const strict = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };

  async function ask(challenge: string, sessionId: string | null) {
    await db.delete(passkeyChallenges).where(lt(passkeyChallenges.expiresAt, new Date()));
    await db.insert(passkeyChallenges).values({ challenge, sessionId, expiresAt: new Date(Date.now() + TIMEOUT) });
  }
  /** Efface la question en la lisant : une seule réponse possible, et seulement pour l'usage prévu. */
  const answer = (sessionId: string | null) => async (challenge: string) => (await db.delete(passkeyChallenges).where(and(
    eq(passkeyChallenges.challenge, challenge), gt(passkeyChallenges.expiresAt, new Date()),
    sessionId ? eq(passkeyChallenges.sessionId, sessionId) : isNull(passkeyChallenges.sessionId),
  )).returning({ challenge: passkeyChallenges.challenge })).length === 1;

  /* ---- Connexion : aucune adresse demandée, donc rien à deviner sur les comptes ---- */
  app.post('/api/auth/passkey/start', strict, async () => {
    const options = await generateAuthenticationOptions({ rpID, userVerification: 'required', timeout: TIMEOUT });
    await ask(options.challenge, null);
    return options;
  });

  app.post('/api/auth/passkey', strict, async (req, reply) => {
    const body = passkeyLoginSchema.parse(req.body);
    const response = body.response as unknown as AuthenticationResponseJSON;
    const refused = new AppError(401, 'passkey_refused');
    const [row] = await db.select({ key: passkeys, user: users }).from(passkeys).innerJoin(users, eq(users.id, passkeys.userId))
      .where(and(eq(passkeys.credentialId, response.id), eq(users.isActive, true), isNull(users.deletedAt)));
    if (!row) throw refused;
    const { key, user } = row;
    if (response.response.userHandle && Buffer.from(response.response.userHandle, 'base64url').toString() !== user.id) throw refused;
    const result = await verifyAuthenticationResponse({
      response, expectedChallenge: answer(null), expectedOrigin: config.origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: key.credentialId, publicKey: new Uint8Array(key.publicKey), counter: key.counter },
    }).catch(() => null);
    if (!result?.verified) throw refused;
    const { newCounter } = result.authenticationInfo;
    // Le compteur est comparé une seconde fois en base : deux copies utilisées en même temps ne passent pas toutes les deux.
    const used = await db.update(passkeys).set({ counter: newCounter, lastUsedAt: new Date() })
      .where(and(eq(passkeys.id, key.id), eq(passkeys.counter, key.counter))).returning({ id: passkeys.id });
    if (used.length !== 1) throw refused;
    await openSession(req, reply, user.id, { shared: body.sharedDevice, strong: true });
    return { ok: true };
  });

  /* ---- Activation : le mot de passe est redemandé, pour qu'un écran laissé ouvert ne suffise pas ---- */
  app.post('/api/me/passkeys/start', strict, async (req, reply) => {
    const session = await requireSession(s, req, reply);
    const { user } = session;
    const { password } = passkeyStartSchema.parse(req.body);
    if (session.shared) throw new AppError(403, 'passkey_shared');
    const attempts = `password:${user.id}`;
    throttle.hit(attempts);
    if (!(await verifyPassword(user.passwordHash, password))) throw new AppError(400, 'invalid_password');
    throttle.reset(attempts);
    const known = await db.select().from(passkeys).where(eq(passkeys.userId, user.id));
    if (known.length >= MAX_KEYS) throw new AppError(409, 'passkey_limit');
    const options = await generateRegistrationOptions({
      rpName: 'Prévéo', rpID, userID: new Uint8Array(Buffer.from(user.id)), userName: user.email, userDisplayName: user.fullName || user.email, timeout: TIMEOUT, attestationType: 'none',
      excludeCredentials: known.map((k) => ({ id: k.credentialId, transports: k.transports })),
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' },
    });
    await ask(options.challenge, session.id);
    return options;
  });

  app.post('/api/me/passkeys', strict, async (req, reply) => {
    const session = await requireSession(s, req, reply);
    const response = passkeyRegisterSchema.parse(req.body).response as unknown as RegistrationResponseJSON;
    const result = await verifyRegistrationResponse({
      response, expectedChallenge: answer(session.id), expectedOrigin: config.origin, expectedRPID: rpID, requireUserVerification: true,
    }).catch(() => null);
    if (!result?.verified) throw new AppError(400, 'passkey_refused');
    const { credential } = result.registrationInfo;
    const label = deviceLabel(req.headers['user-agent']);
    const added = await db.insert(passkeys).values({
      userId: session.user.id, credentialId: credential.id, publicKey: Buffer.from(credential.publicKey), counter: credential.counter, transports: credential.transports ?? [], label,
    }).onConflictDoNothing().returning({ id: passkeys.id });
    if (!added.length) throw new AppError(409, 'passkey_exists');
    send({
      to: session.user.email, subject: 'Connexion par Face ID ou empreinte activée',
      text: `La connexion par Face ID ou empreinte vient d'être activée sur votre compte (${label}).\n\nCe n'est pas vous ? Changez votre mot de passe : cela supprime aussi cet accès.`,
    });
    return { ok: true };
  });

  app.get('/api/me/passkeys', async (req, reply): Promise<Passkey[]> => {
    const { user } = await requireSession(s, req, reply);
    const rows = await db.select().from(passkeys).where(eq(passkeys.userId, user.id)).orderBy(desc(passkeys.createdAt));
    return rows.map((k) => ({ id: k.id, label: k.label, createdAt: k.createdAt.toISOString(), lastUsedAt: k.lastUsedAt?.toISOString() ?? null }));
  });

  app.delete('/api/me/passkeys/:id', async (req, reply) => {
    const { user } = await requireSession(s, req, reply);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const gone = await db.delete(passkeys).where(and(eq(passkeys.id, id), eq(passkeys.userId, user.id))).returning({ id: passkeys.id });
    if (!gone.length) throw new AppError(404, 'not_found');
    return { ok: true };
  });
}
