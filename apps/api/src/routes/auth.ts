import {
  acceptSchema, changePasswordSchema, codeBodySchema, forgotSchema, loginSchema, type Device, type Me, myRemindersSchema, profileSchema, tokenSchema,
} from '@preveo/shared';
import { and, desc, eq, gt, isNull, lt, ne, or, sql } from 'drizzle-orm';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { type Db, type Tx, withContext } from '../db/client.ts';
import { authTokens, organizationMembers, sessions, users } from '../db/schema.ts';
import { codeMandatoryFor, COOKIE, currentMembership, membershipsOf, requireSession, type Services, type Session, sessionLifetime, setSessionCookie } from '../lib/context.ts';
import {
  decrypt, encrypt, hashPassword, newRecoveryCodes, newToken, newTotpSecret, NO_PASSWORD, recoveryHash, sha256, totpStep, totpUri, verifyPassword,
} from '../lib/crypto.ts';
import { AppError } from '../lib/errors.ts';
import { Throttle } from '../lib/throttle.ts';
import { forgetPasskeys, passkeyRoutes } from './passkeys.ts';

const HOUR = 3_600_000;
type User = typeof users.$inferSelect;

/** Crée un lien à usage unique ; le jeton est placé après « # » pour ne jamais apparaître dans un journal de serveur. */
export async function createAuthLink(s: Services, db: Db | Tx, userId: string, purpose: 'invitation' | 'password_reset') {
  const token = newToken();
  await db.update(authTokens).set({ usedAt: new Date() }).where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({
    userId, purpose, tokenHash: sha256(token), expiresAt: new Date(Date.now() + (purpose === 'invitation' ? 72 * HOUR : HOUR / 2)),
  });
  return `${s.config.origin}/lien#${token}`;
}

const deviceLabel = (ua = '') => {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS X/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Appareil';
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : '';
  return [os, browser].filter(Boolean).join(', ');
};

export function authRoutes(app: FastifyInstance, s: Services) {
  const { db, config, mailer } = s;
  const throttle = new Throttle();
  const strict = { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } };
  const send = (mail: Parameters<typeof mailer.send>[0]) => void mailer.send(mail).catch((e) => app.log.error(e, 'E-mail non envoyé'));

  /** Vérifie un code de l'application ou un code de secours, et le consomme dans la même requête SQL. */
  async function consumeCode(user: User, code: string): Promise<boolean> {
    if (!user.totpSecretEnc || !user.totpEnabledAt) return false;
    const digits = code.replace(/\s/g, '');
    if (/^\d{6}$/.test(digits)) {
      const step = totpStep(decrypt(config.key, user.totpSecretEnc), digits);
      if (step === null) return false;
      const used = await db.update(users).set({ totpLastStep: step })
        .where(and(eq(users.id, user.id), or(isNull(users.totpLastStep), lt(users.totpLastStep, step)))).returning({ id: users.id });
      return used.length === 1;
    }
    const h = recoveryHash(config.key, code);
    const used = await db.update(users).set({ recoveryHashes: sql`array_remove(${users.recoveryHashes}, ${h})` })
      .where(and(eq(users.id, user.id), sql`${h} = any(${users.recoveryHashes})`)).returning({ id: users.id });
    return used.length === 1;
  }

  /** Code demandé à une personne déjà connectée ; les essais sont limités comme à la connexion. */
  async function confirmCode(session: Session, code: string) {
    const key = `code:${session.user.id}`;
    throttle.hit(key);
    if (!(await consumeCode(session.user, code))) throw new AppError(400, 'invalid_code');
    throttle.reset(key);
    await db.update(sessions).set({ mfaAt: new Date() }).where(eq(sessions.id, session.id));
  }

  const revokeOthers = (tx: Db | Tx, userId: string, keep?: string) => tx.update(sessions).set({ revokedAt: new Date() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), keep ? ne(sessions.id, keep) : undefined));

  /** Un nouveau mot de passe ferme aussi les accès donnés à une IA et les clés d'accès : c'est le geste fait quand on doute de son compte. */
  const revokeAi = (tx: Db | Tx, userId: string) => tx.execute(sql`update ai_connections set revoked_at = now() where user_id = ${userId} and revoked_at is null`);

  /** « strong » : la personne vient de prouver plus que son mot de passe (code, Face ID ou empreinte). */
  async function openSession(req: FastifyRequest, reply: FastifyReply, userId: string, { shared, strong }: { shared: boolean; strong: boolean }) {
    const token = newToken();
    const now = new Date();
    await db.insert(sessions).values({
      userId, tokenHash: sha256(token), clientKind: 'web', isSharedDevice: shared, mfaAt: strong ? now : null,
      deviceLabel: deviceLabel(req.headers['user-agent']), expiresAt: new Date(now.getTime() + sessionLifetime(shared)),
    });
    await db.update(users).set({ lastLoginAt: now }).where(eq(users.id, userId));
    setSessionCookie(reply, config, token, shared);
  }
  passkeyRoutes(app, s, { throttle, send, deviceLabel, openSession });

  app.post('/api/auth/login', strict, async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const email = body.email.toLowerCase();
    const failures = throttle.hit(`login:${email}`);
    const [user] = await db.select().from(users).where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)));
    const passwordOk = await verifyPassword(user?.passwordHash, body.password);
    const fail = (code: string) => {
      if (failures === 5 && user) send({
        to: user.email, subject: 'Tentatives de connexion à votre compte',
        text: "Plusieurs essais de connexion ont échoué sur votre compte. Si ce n'est pas vous, changez votre mot de passe.",
      });
      return new AppError(401, code);
    };
    if (!user || !passwordOk || !user.isActive) throw fail('invalid_credentials');
    if (user.totpEnabledAt) {
      if (!body.code) { throttle.reset(`login:${email}`); throw new AppError(401, 'code_required'); }
      throttle.hit(`code:${user.id}`);
      if (!(await consumeCode(user, body.code))) throw new AppError(401, 'invalid_code');
      throttle.reset(`code:${user.id}`);
    }
    throttle.reset(`login:${email}`);
    await openSession(req, reply, user.id, { shared: body.sharedDevice, strong: Boolean(user.totpEnabledAt) });
    return { ok: true };
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[COOKIE];
    if (token) await db.update(sessions).set({ revokedAt: new Date() }).where(eq(sessions.tokenHash, sha256(token)));
    reply.clearCookie(COOKIE, { path: '/' });
    return { ok: true };
  });

  app.post('/api/auth/forgot', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req) => {
    const { email } = forgotSchema.parse(req.body);
    // Réponse immédiate et identique, que l'adresse existe ou non.
    void (async () => {
      const [user] = await db.select().from(users).where(and(sql`lower(${users.email}) = ${email.toLowerCase()}`, eq(users.isActive, true), isNull(users.deletedAt)));
      if (!user) return;
      const link = await createAuthLink(s, db, user.id, 'password_reset');
      await mailer.send({ to: user.email, subject: 'Choisir un nouveau mot de passe', text: `Ouvrez ce lien dans les 30 minutes :\n${link}\n\nVous n'avez rien demandé ? Ignorez ce message.` });
    })().catch((e) => app.log.error(e, 'Lien de réinitialisation non envoyé'));
    return { ok: true };
  });

  const openToken = (tx: Db | Tx, token: string) => tx.select({ token: authTokens, user: users }).from(authTokens)
    .innerJoin(users, eq(users.id, authTokens.userId))
    .where(and(eq(authTokens.tokenHash, sha256(token)), isNull(authTokens.usedAt), gt(authTokens.expiresAt, new Date()), eq(users.isActive, true), isNull(users.deletedAt)));

  app.post('/api/auth/token', strict, async (req) => {
    const [row] = await openToken(db, tokenSchema.parse(req.body).token);
    if (!row) throw new AppError(400, 'invalid_link');
    return { purpose: row.token.purpose, email: row.user.email, fullName: row.user.fullName };
  });

  app.post('/api/auth/accept', strict, async (req) => {
    const body = acceptSchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);
    await db.transaction(async (tx) => {
      const [row] = await openToken(tx, body.token);
      const used = row && await tx.update(authTokens).set({ usedAt: new Date() })
        .where(and(eq(authTokens.id, row.token.id), isNull(authTokens.usedAt))).returning({ id: authTokens.id });
      if (!row || used?.length !== 1) throw new AppError(400, 'invalid_link');
      // Une invitation ne remplace jamais un mot de passe déjà choisi.
      if (row.token.purpose === 'invitation' && row.user.passwordHash !== NO_PASSWORD) throw new AppError(400, 'invalid_link');
      await tx.update(users).set({ passwordHash, ...(row.token.purpose === 'invitation' && body.fullName ? { fullName: body.fullName } : {}) }).where(eq(users.id, row.user.id));
      await revokeOthers(tx, row.user.id);
      await revokeAi(tx, row.user.id);
      await forgetPasskeys(tx, row.user.id);
    });
    return { ok: true };
  });

  app.get('/api/me', async (req, reply): Promise<Me> => {
    const session = await requireSession(s, req, reply);
    const { all, current, codeMandatory, mfaSetupRequired } = await currentMembership(s, req, session);
    const { id, email, fullName, totpEnabledAt } = session.user;
    return {
      user: { id, email, fullName, totpEnabled: Boolean(totpEnabledAt) }, sharedDevice: session.shared,
      organizations: all.map((o) => ({ id: o.id, name: o.name, role: o.role })),
      organizationId: current.id, organizationName: current.name, role: current.role, scope: current.scope, reminders: current.reminders, codeMandatory, mfaSetupRequired,
    };
  });

  app.patch('/api/me', async (req, reply) => {
    const session = await requireSession(s, req, reply);
    await db.update(users).set(profileSchema.parse(req.body)).where(eq(users.id, session.user.id));
    return { ok: true };
  });

  app.put('/api/me/reminders', async (req, reply) => {
    const session = await requireSession(s, req, reply);
    const { current } = await currentMembership(s, req, session);
    const { reminders } = myRemindersSchema.parse(req.body);
    await withContext(db, { userId: session.user.id, organizationId: current.id }, (tx) => tx.update(organizationMembers).set({ reminders }).where(and(eq(organizationMembers.organizationId, current.id), eq(organizationMembers.userId, session.user.id))));
    return { ok: true };
  });

  app.post('/api/me/password', strict, async (req, reply) => {
    const session = await requireSession(s, req, reply);
    const body = changePasswordSchema.parse(req.body);
    const key = `password:${session.user.id}`;
    throttle.hit(key);
    if (!(await verifyPassword(session.user.passwordHash, body.current))) throw new AppError(400, 'invalid_password');
    throttle.reset(key);
    const passwordHash = await hashPassword(body.next);
    await db.transaction(async (tx) => {
      await tx.update(users).set({ passwordHash }).where(eq(users.id, session.user.id));
      await revokeOthers(tx, session.user.id, session.id);
      await revokeAi(tx, session.user.id);
      await forgetPasskeys(tx, session.user.id);
    });
    return { ok: true };
  });

  app.post('/api/me/totp/start', strict, async (req, reply) => {
    const { user } = await requireSession(s, req, reply);
    if (user.totpEnabledAt) throw new AppError(409, 'totp_already_enabled');
    const secret = newTotpSecret();
    await db.update(users).set({ totpSecretEnc: encrypt(config.key, secret), totpLastStep: null }).where(and(eq(users.id, user.id), isNull(users.totpEnabledAt)));
    return { secret, uri: totpUri(secret, user.email) };
  });

  app.post('/api/me/totp/enable', strict, async (req, reply) => {
    const session = await requireSession(s, req, reply);
    const { user } = session;
    const { code } = codeBodySchema.parse(req.body);
    if (user.totpEnabledAt) throw new AppError(409, 'totp_already_enabled');
    if (!user.totpSecretEnc) throw new AppError(400, 'totp_not_started');
    throttle.hit(`code:${user.id}`);
    const step = totpStep(decrypt(config.key, user.totpSecretEnc), code.replace(/\s/g, ''));
    if (step === null) throw new AppError(400, 'invalid_code');
    throttle.reset(`code:${user.id}`);
    const codes = newRecoveryCodes();
    await db.update(users).set({ totpEnabledAt: new Date(), totpLastStep: step, recoveryHashes: codes.map((c) => recoveryHash(config.key, c)) }).where(eq(users.id, user.id));
    await db.update(sessions).set({ mfaAt: new Date() }).where(eq(sessions.id, session.id));
    await revokeOthers(db, user.id, session.id);
    return { recoveryCodes: codes };
  });

  app.post('/api/me/totp/disable', strict, async (req, reply) => {
    const session = await requireSession(s, req, reply);
    const { code } = codeBodySchema.parse(req.body);
    if ((await membershipsOf(db, session.user.id)).some((m) => codeMandatoryFor(s, m))) throw new AppError(403, 'totp_mandatory');
    await confirmCode(session, code);
    await db.update(users).set({ totpEnabledAt: null, totpSecretEnc: null, totpLastStep: null, recoveryHashes: [] }).where(eq(users.id, session.user.id));
    return { ok: true };
  });

  app.post('/api/me/confirm', strict, async (req, reply) => {
    const session = await requireSession(s, req, reply);
    await confirmCode(session, codeBodySchema.parse(req.body).code);
    return { ok: true };
  });

  app.get('/api/me/devices', async (req, reply): Promise<Device[]> => {
    const session = await requireSession(s, req, reply);
    const rows = await db.select().from(sessions).where(and(eq(sessions.userId, session.user.id), isNull(sessions.revokedAt), gt(sessions.expiresAt, new Date()))).orderBy(desc(sessions.lastSeenAt));
    return rows.map((r) => ({ id: r.id, label: r.deviceLabel ?? '', lastSeenAt: r.lastSeenAt.toISOString(), shared: r.isSharedDevice, current: r.id === session.id }));
  });

  app.delete('/api/me/devices/:id', async (req, reply) => {
    const session = await requireSession(s, req, reply);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const rows = await db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.id, id), eq(sessions.userId, session.user.id))).returning({ id: sessions.id });
    if (!rows.length) throw new AppError(404, 'not_found');
    return { ok: true };
  });
}
