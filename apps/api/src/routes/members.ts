import {
  accessSchema, can, type InviteResult, inviteSchema, type Member, memberUnitSchema, type Teams, unitCreateSchema, unitUpdateSchema,
} from '@preveo/shared';
import { and, asc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { byName, pgCode, type Tx } from '../db/client.ts';
import { accessGrants, companies, organizationMembers, orgUnitMembers, orgUnits, sessions, sites, users } from '../db/schema.ts';
import { audit, inOrg, membershipsOf, type OrgContext, requireOrg, requireRecentCode, type Services } from '../lib/context.ts';
import { NO_PASSWORD } from '../lib/crypto.ts';
import { AppError, notFound } from '../lib/errors.ts';
import { createAuthLink } from './auth.ts';
import { forgetPasskeys } from './passkeys.ts';

const idParam = z.object({ id: z.uuid() });
type Access = z.output<typeof accessSchema>;

export function memberRoutes(app: FastifyInstance, s: Services) {
  /** Verrouille les administrateurs pour que deux retraits simultanés n'en laissent pas zéro. */
  async function keepOneAdmin(tx: Tx, c: OrgContext, userId: string) {
    const admins = await tx.select({ userId: organizationMembers.userId, hash: users.passwordHash }).from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, c.organizationId), eq(organizationMembers.role, 'admin'), isNull(organizationMembers.revokedAt)))
      .orderBy(asc(organizationMembers.userId)).for('update', { of: organizationMembers });
    if (!admins.some((a) => a.userId !== userId && a.hash !== NO_PASSWORD)) throw new AppError(409, 'last_admin');
  }

  async function replaceGrants(tx: Tx, c: OrgContext, userId: string, access: Access) {
    await tx.update(accessGrants).set({ revokedAt: new Date() }).where(and(eq(accessGrants.userId, userId), isNull(accessGrants.revokedAt)));
    if (access.scope === 'all' || !access.grants.length) return;
    const ids = [...new Set(access.grants.map((g) => g.siteId))];
    const known = await tx.select({ id: sites.id }).from(sites).where(and(inArray(sites.id, ids), eq(sites.companyId, c.companyId), isNull(sites.deletedAt)));
    if (known.length !== ids.length || ids.length !== access.grants.length) throw new AppError(400, 'invalid_sites');
    await tx.insert(accessGrants).values(access.grants.map((g) => ({ ...g, userId, organizationId: c.organizationId, companyId: c.companyId })));
  }
  /** Un administrateur a toujours accès à toute l'entreprise. */
  const normalize = (a: Access): Access => (a.role === 'admin' ? { role: 'admin', scope: 'all', grants: [] } : a);

  async function findMember(tx: Tx, c: OrgContext, userId: string) {
    const [row] = await tx.select({ member: organizationMembers, user: users }).from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, c.organizationId), eq(organizationMembers.userId, userId), isNull(organizationMembers.revokedAt)));
    if (!row) throw notFound();
    return row;
  }

  /**
   * Le lien d'invitation ouvre le compte. Sans serveur d'e-mail il est montré à l'administrateur :
   * jamais pour une personne déjà invitée par une autre entreprise, dont il ouvrirait aussi les données.
   */
  async function inviteLink(tx: Tx, c: OrgContext, userId: string) {
    if (!s.mailer.enabled && (await membershipsOf(s.db, userId)).some((m) => m.id !== c.organizationId)) return null;
    return createAuthLink(s, tx, userId, 'invitation');
  }

  async function sendInvite(c: OrgContext, to: string, link: string | null) {
    await s.mailer.send({
      to, subject: `Invitation : ${c.organizationName}`,
      text: `${c.session.user.fullName} vous donne accès à ${c.organizationName}.\n${link ? `Choisissez votre mot de passe dans les 72 heures :\n${link}` : `Connectez-vous avec votre compte habituel :\n${s.config.origin}`}`,
    });
  }

  app.get('/api/members', async (req, reply): Promise<Member[]> => {
    const c = await requireOrg(s, req, reply, can.manageMembers);
    return inOrg(s, c, async (tx) => {
      const rows = await tx.select({ m: organizationMembers, u: users }).from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId))
        .where(and(eq(organizationMembers.organizationId, c.organizationId), isNull(organizationMembers.revokedAt))).orderBy(byName(users.fullName));
      const grants = await tx.select().from(accessGrants).where(and(eq(accessGrants.companyId, c.companyId), isNull(accessGrants.revokedAt)));
      return rows.map(({ m, u }) => ({
        userId: u.id, email: u.email, fullName: u.fullName, role: m.role, scope: m.scope,
        grants: grants.flatMap((g) => (g.userId === u.id && g.siteId ? [{ siteId: g.siteId, permission: g.permission }] : [])),
        status: u.passwordHash === NO_PASSWORD ? 'invited' : 'active', totpEnabled: Boolean(u.totpEnabledAt), lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
      }));
    });
  });

  app.post('/api/members', async (req, reply): Promise<InviteResult> => {
    const c = await requireOrg(s, req, reply, can.manageMembers);
    const { email, fullName, ...rest } = inviteSchema.parse(req.body);
    requireRecentCode(s, c.session);
    const access = normalize(rest);
    const result = await inOrg(s, c, async (tx) => {
      await tx.insert(users).values({ email, fullName, passwordHash: NO_PASSWORD }).onConflictDoNothing();
      const [user] = await tx.select().from(users).where(and(sql`lower(${users.email}) = ${email}`, isNull(users.deletedAt)));
      if (!user) throw notFound();
      const [existing] = await tx.select().from(organizationMembers).where(and(eq(organizationMembers.organizationId, c.organizationId), eq(organizationMembers.userId, user.id)));
      if (existing && !existing.revokedAt) throw new AppError(409, 'already_member');
      if (existing) await tx.update(organizationMembers).set({ role: access.role, scope: access.scope, revokedAt: null, accessVersion: sql`${organizationMembers.accessVersion} + 1` })
        .where(and(eq(organizationMembers.organizationId, c.organizationId), eq(organizationMembers.userId, user.id)));
      else await tx.insert(organizationMembers).values({ organizationId: c.organizationId, userId: user.id, role: access.role, scope: access.scope });
      await replaceGrants(tx, c, user.id, access);
      await audit(tx, c, 'create', 'member', user.id);
      return { userId: user.id, link: user.passwordHash === NO_PASSWORD ? await inviteLink(tx, c, user.id) : null };
    });
    if (!s.mailer.enabled) return result;
    await sendInvite(c, email, result.link).catch((e) => { req.log.error(e); throw new AppError(502, 'mail_failed'); });
    return { userId: result.userId, link: null };
  });

  app.post('/api/members/:id/invite', async (req, reply): Promise<InviteResult> => {
    const c = await requireOrg(s, req, reply, can.manageMembers);
    const { id } = idParam.parse(req.params);
    requireRecentCode(s, c.session);
    const { link, email } = await inOrg(s, c, async (tx) => {
      const { user } = await findMember(tx, c, id);
      if (user.passwordHash !== NO_PASSWORD) throw new AppError(409, 'already_active');
      return { email: user.email, link: await inviteLink(tx, c, id) };
    });
    if (!s.mailer.enabled) return { userId: id, link };
    await sendInvite(c, email, link).catch((e) => { req.log.error(e); throw new AppError(502, 'mail_failed'); });
    return { userId: id, link: null };
  });

  app.put('/api/members/:id/access', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageMembers);
    const { id } = idParam.parse(req.params);
    const access = normalize(accessSchema.parse(req.body));
    requireRecentCode(s, c.session);
    await inOrg(s, c, async (tx) => {
      const { member } = await findMember(tx, c, id);
      if (member.role === 'admin' && access.role !== 'admin') await keepOneAdmin(tx, c, id);
      await tx.update(organizationMembers).set({ role: access.role, scope: access.scope, accessVersion: sql`${organizationMembers.accessVersion} + 1` })
        .where(and(eq(organizationMembers.organizationId, c.organizationId), eq(organizationMembers.userId, id)));
      await replaceGrants(tx, c, id, access);
      await audit(tx, c, 'update', 'member', id);
    });
    return { ok: true };
  });

  app.delete('/api/members/:id', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageMembers);
    const { id } = idParam.parse(req.params);
    requireRecentCode(s, c.session);
    await inOrg(s, c, async (tx) => {
      const { member } = await findMember(tx, c, id);
      if (member.role === 'admin') await keepOneAdmin(tx, c, id);
      const now = new Date();
      await tx.update(organizationMembers).set({ revokedAt: now, accessVersion: sql`${organizationMembers.accessVersion} + 1` })
        .where(and(eq(organizationMembers.organizationId, c.organizationId), eq(organizationMembers.userId, id)));
      await tx.update(accessGrants).set({ revokedAt: now }).where(and(eq(accessGrants.userId, id), isNull(accessGrants.revokedAt)));
      await tx.update(orgUnitMembers).set({ deletedAt: now }).where(and(eq(orgUnitMembers.userId, id), isNull(orgUnitMembers.deletedAt)));
      await tx.update(orgUnits).set({ managerUserId: null }).where(eq(orgUnits.managerUserId, id));
      await audit(tx, c, 'delete', 'member', id);
    });
    // Le départ ferme les sessions, sauf si la personne travaille encore dans une autre entreprise abonnée.
    if (!(await membershipsOf(s.db, id)).length) await s.db.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, id), isNull(sessions.revokedAt)));
    return { ok: true };
  });

  app.post('/api/members/:id/reset-code', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageMembers);
    const { id } = idParam.parse(req.params);
    requireRecentCode(s, c.session);
    // Une entreprise ne peut pas affaiblir le compte d'une personne qui a aussi accès à une autre.
    if (id === c.userId || (await membershipsOf(s.db, id)).some((m) => m.id !== c.organizationId)) throw new AppError(403, 'forbidden');
    await inOrg(s, c, async (tx) => {
      await findMember(tx, c, id);
      await tx.update(users).set({ totpEnabledAt: null, totpSecretEnc: null, totpLastStep: null, recoveryHashes: [] }).where(eq(users.id, id));
      await tx.update(sessions).set({ revokedAt: new Date() }).where(and(eq(sessions.userId, id), isNull(sessions.revokedAt)));
      // Même geste qu'un téléphone perdu : ses connexions par Face ID ou empreinte partent aussi.
      await forgetPasskeys(tx, id);
      await audit(tx, c, 'update', 'member_code', id);
    });
    return { ok: true };
  });

  /* ---- Hiérarchie : lisible par tous, modifiable par l'administrateur ---- */
  app.get('/api/teams', async (req, reply): Promise<Teams> => {
    const c = await requireOrg(s, req, reply);
    return inOrg(s, c, async (tx) => {
      const units = await tx.select().from(orgUnits).where(and(eq(orgUnits.companyId, c.companyId), isNull(orgUnits.deletedAt))).orderBy(asc(orgUnits.sortOrder), asc(orgUnits.createdAt));
      const people = await tx.select({ userId: users.id, fullName: users.fullName, unitId: orgUnitMembers.unitId, jobTitle: orgUnitMembers.jobTitle })
        .from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId))
        .leftJoin(orgUnitMembers, and(eq(orgUnitMembers.userId, users.id), eq(orgUnitMembers.companyId, c.companyId), isNull(orgUnitMembers.deletedAt)))
        .where(and(eq(organizationMembers.organizationId, c.organizationId), isNull(organizationMembers.revokedAt))).orderBy(byName(users.fullName));
      const [company] = await tx.select({ days: companies.escalateAfterDays }).from(companies).where(eq(companies.id, c.companyId));
      return { units: units.map(({ id, name, kind, parentId, managerUserId, managerName }) => ({ id, name, kind, parentId, managerUserId, managerName })), people, escalateAfterDays: company!.days };
    });
  });

  const unitErrors = (e: unknown): never => {
    const code = pgCode(e);
    if (code === '23514') throw new AppError(409, 'unit_cycle');
    if (code === '23505') throw new AppError(409, 'second_sipp');
    if (code === '23503') throw new AppError(400, 'invalid_unit');
    throw e;
  };
  async function checkRefs(tx: Tx, c: OrgContext, parentId?: string, managerUserId?: string | null) {
    if (parentId) {
      const [p] = await tx.select({ id: orgUnits.id }).from(orgUnits).where(and(eq(orgUnits.id, parentId), eq(orgUnits.companyId, c.companyId), isNull(orgUnits.deletedAt)));
      if (!p) throw new AppError(400, 'invalid_unit');
    }
    if (managerUserId) await findMember(tx, c, managerUserId);
  }

  app.post('/api/teams', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageTeams);
    const body = unitCreateSchema.parse(req.body);
    return inOrg(s, c, async (tx) => {
      await checkRefs(tx, c, body.parentId, body.managerUserId);
      const [row] = await tx.insert(orgUnits).values({ ...body, organizationId: c.organizationId, companyId: c.companyId }).returning({ id: orgUnits.id });
      await audit(tx, c, 'create', 'org_unit', row!.id);
      return row;
    }).catch(unitErrors);
  });

  app.patch('/api/teams/:id', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageTeams);
    const { id } = idParam.parse(req.params);
    const body = unitUpdateSchema.parse(req.body);
    if (!Object.keys(body).length) return { ok: true };
    await inOrg(s, c, async (tx) => {
      const [unit] = await tx.select().from(orgUnits).where(and(eq(orgUnits.id, id), eq(orgUnits.companyId, c.companyId), isNull(orgUnits.deletedAt)));
      if (!unit) throw notFound();
      if (!unit.parentId && (body.parentId || body.kind)) throw new AppError(409, 'root_unit');
      await checkRefs(tx, c, body.parentId, body.managerUserId);
      await tx.update(orgUnits).set({ ...body, ...(body.managerUserId !== undefined ? { managerName: null } : {}) }).where(eq(orgUnits.id, id));
      await audit(tx, c, 'update', 'org_unit', id);
    }).catch(unitErrors);
    return { ok: true };
  });

  app.delete('/api/teams/:id', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageTeams);
    const { id } = idParam.parse(req.params);
    await inOrg(s, c, async (tx) => {
      const [unit] = await tx.select().from(orgUnits).where(and(eq(orgUnits.id, id), eq(orgUnits.companyId, c.companyId), isNull(orgUnits.deletedAt)));
      if (!unit) throw notFound();
      if (!unit.parentId) throw new AppError(409, 'root_unit');
      // Rien ne se perd : équipes et personnes remontent au niveau supérieur.
      await tx.update(orgUnits).set({ parentId: unit.parentId }).where(and(eq(orgUnits.parentId, id), isNull(orgUnits.deletedAt)));
      await tx.update(orgUnitMembers).set({ unitId: unit.parentId }).where(and(eq(orgUnitMembers.unitId, id), isNull(orgUnitMembers.deletedAt)));
      await tx.update(orgUnits).set({ deletedAt: new Date() }).where(and(eq(orgUnits.id, id), ne(orgUnits.kind, 'management')));
      await audit(tx, c, 'delete', 'org_unit', id);
    });
    return { ok: true };
  });

  app.put('/api/members/:id/unit', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageTeams);
    const { id } = idParam.parse(req.params);
    const body = memberUnitSchema.parse(req.body);
    await inOrg(s, c, async (tx) => {
      await findMember(tx, c, id);
      await checkRefs(tx, c, body.unitId ?? undefined);
      await tx.update(orgUnitMembers).set({ deletedAt: new Date() }).where(and(eq(orgUnitMembers.userId, id), eq(orgUnitMembers.companyId, c.companyId), isNull(orgUnitMembers.deletedAt)));
      if (body.unitId) await tx.insert(orgUnitMembers).values({ organizationId: c.organizationId, companyId: c.companyId, userId: id, unitId: body.unitId, jobTitle: body.jobTitle });
      await audit(tx, c, 'update', 'org_unit_member', id);
    });
    return { ok: true };
  });
}
