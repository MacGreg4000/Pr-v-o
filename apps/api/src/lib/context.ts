import type { Role } from '@preveo/shared';
import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Config } from '../config.ts';
import { type Db, type Tx, withContext } from '../db/client.ts';
import { accessGrants, auditLogs, companies, organizationMembers, organizations, sessions, users } from '../db/schema.ts';
import { sha256 } from './crypto.ts';
import { AppError, forbidden, notFound } from './errors.ts';
import type { Mailer } from './mailer.ts';
import type { Pusher } from './push.ts';
import type { Storage } from './storage.ts';

export type Services = { config: Config; db: Db; mailer: Mailer; storage: Storage; push?: Pusher };
export type Session = { id: string; mfaAt: Date | null; shared: boolean; user: typeof users.$inferSelect };
export type OrgContext = {
  session: Session; userId: string; organizationId: string; organizationName: string; companyId: string;
  role: Role; scope: 'all' | 'assigned';
  /** Sites accessibles quand scope = 'assigned'. */
  grants: Map<string, 'read' | 'write'>;
};

export const COOKIE = 'preveo_session';
const DAY = 86_400_000;
export const sessionLifetime = (shared: boolean) => (shared ? DAY / 2 : 30 * DAY);
/** Durée pendant laquelle un code saisi vaut confirmation pour changer des droits. */
const CONFIRM_MS = 15 * 60_000;

export function setSessionCookie(reply: FastifyReply, config: Config, token: string, shared: boolean) {
  reply.setCookie(COOKIE, token, {
    path: '/', httpOnly: true, sameSite: 'lax', secure: config.secureCookie,
    // Ordinateur partagé : le cookie disparaît avec le navigateur.
    ...(shared ? {} : { maxAge: sessionLifetime(false) / 1000 }),
  });
}

export async function requireSession(s: Services, req: FastifyRequest, reply: FastifyReply): Promise<Session> {
  const token = req.cookies[COOKIE];
  const now = new Date();
  const [row] = token ? await s.db.select({ session: sessions, user: users }).from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, sha256(token)), isNull(sessions.revokedAt), gt(sessions.expiresAt, now),
      eq(users.isActive, true), isNull(users.deletedAt))) : [];
  if (!row || !token) throw new AppError(401, 'unauthenticated');
  const { session, user } = row;
  if (now.getTime() - session.lastSeenAt.getTime() > 5 * 60_000) {
    const shared = session.isSharedDevice;
    await s.db.update(sessions).set({ lastSeenAt: now, ...(shared ? {} : { expiresAt: new Date(now.getTime() + sessionLifetime(false)) }) })
      .where(eq(sessions.id, session.id));
    setSessionCookie(reply, s.config, token, shared);
  }
  return { id: session.id, mfaAt: session.mfaAt, shared: session.isSharedDevice, user };
}

export const membershipsOf = (db: Db, userId: string) => withContext(db, { userId }, (tx) =>
  tx.select({ id: organizations.id, name: organizations.name, requireMfa: organizations.requireMfa, role: organizationMembers.role, scope: organizationMembers.scope, reminders: organizationMembers.reminders })
    .from(organizationMembers).innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(and(eq(organizationMembers.userId, userId), isNull(organizationMembers.revokedAt), isNull(organizations.deletedAt)))
    .orderBy(asc(organizationMembers.createdAt)));

export const codeMandatoryFor = (s: Services, m: { role: Role; requireMfa: boolean }) => m.requireMfa || (m.role === 'admin' && s.config.adminCodeRequired);

/** L'entreprise demandée par l'écran n'est qu'un souhait : elle est retenue seulement si la personne en est membre. */
export async function currentMembership(s: Services, req: FastifyRequest, session: Session) {
  const all = await membershipsOf(s.db, session.user.id);
  // Une balise <img> ne peut pas envoyer d'en-tête : le logo passe l'identifiant dans l'adresse.
  const wanted = req.headers['x-organization-id'] ?? (req.query as { organization?: string }).organization;
  const current = wanted ? all.find((m) => m.id === wanted) : all[0];
  if (!current) throw wanted ? notFound() : new AppError(403, 'no_organization');
  const codeMandatory = codeMandatoryFor(s, current);
  return { all, current, codeMandatory, mfaSetupRequired: codeMandatory && !session.user.totpEnabledAt };
}

export async function requireOrg(s: Services, req: FastifyRequest, reply: FastifyReply, allowed?: (role: Role) => boolean): Promise<OrgContext> {
  const session = await requireSession(s, req, reply);
  const { current, mfaSetupRequired } = await currentMembership(s, req, session);
  if (mfaSetupRequired) throw new AppError(403, 'mfa_setup_required');
  if (allowed && !allowed(current.role)) throw forbidden();
  return contextFor(s, session, current);
}

/** Contexte d'une personne dans une entreprise : même calcul pour l'écran et pour une IA connectée. */
export function contextFor(s: Services, session: Session, current: { id: string; name: string; role: Role; scope: 'all' | 'assigned' }): Promise<OrgContext> {
  const userId = session.user.id;
  return withContext(s.db, { userId, organizationId: current.id }, async (tx) => {
    const [company] = await tx.select({ id: companies.id }).from(companies).where(isNull(companies.deletedAt)).orderBy(asc(companies.createdAt)).limit(1);
    if (!company) throw notFound();
    const rows = current.scope === 'all' ? [] : await tx.select().from(accessGrants)
      .where(and(eq(accessGrants.userId, userId), eq(accessGrants.companyId, company.id), isNull(accessGrants.revokedAt)));
    return {
      session, userId, organizationId: current.id, organizationName: current.name, companyId: company.id, role: current.role, scope: current.scope,
      grants: new Map(rows.flatMap((g) => (g.siteId ? [[g.siteId, g.permission] as const] : []))),
    };
  });
}

/** Changer des droits exige un code saisi récemment. */
export function requireRecentCode(s: Services, session: Session) {
  if (!s.config.adminCodeRequired && !session.user.totpEnabledAt) return;
  if (!session.mfaAt || Date.now() - session.mfaAt.getTime() > CONFIRM_MS) throw new AppError(403, 'confirm_code_required');
}

export const inOrg = <T>(s: Services, c: OrgContext, run: (tx: Tx) => Promise<T>) =>
  withContext(s.db, { userId: c.userId, organizationId: c.organizationId }, run);

export const audit = (tx: Tx, c: OrgContext, action: typeof auditLogs.$inferInsert['action'], entityType: string, entityId?: string) =>
  tx.insert(auditLogs).values({ organizationId: c.organizationId, companyId: c.companyId, userId: c.userId, action, entityType, entityId });
