import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { type BackupStatus, can, companySchema, exportLogSchema, LOGO_MAX_BYTES, normalizeBce, type Company, type ReminderStatus, type Site, siteSchema } from '@preveo/shared';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { z } from 'zod';
import { byName } from '../db/client.ts';
import { companies, mediaFiles, sites } from '../db/schema.ts';
import { audit, inOrg, type OrgContext, requireOrg, type Services } from '../lib/context.ts';
import { sha256 } from '../lib/crypto.ts';
import { AppError, forbidden, notFound } from '../lib/errors.ts';
import { sendTest } from '../lib/reminders.ts';

const idParam = z.object({ id: z.uuid() });
const backupFile = z.object({ ok: z.boolean(), at: z.number().nullable() });
const BACKUP_MAX_AGE = 36 * 3_600_000;
const writable = (c: OrgContext, siteId: string) => can.manageSites(c.role) && (c.scope === 'all' || c.grants.get(siteId) === 'write');

export function companyRoutes(app: FastifyInstance, s: Services) {
  app.get('/api/company', async (req, reply): Promise<Company> => {
    const c = await requireOrg(s, req, reply);
    const [row] = await inOrg(s, c, (tx) => tx.select().from(companies).where(eq(companies.id, c.companyId)));
    const { organizationId: _o, createdAt: _c, deletedAt: _d, hasCppt: _h, ...company } = row!;
    return company;
  });

  app.get('/api/backup', async (req, reply): Promise<BackupStatus> => {
    await requireOrg(s, req, reply, can.manageCompany);
    const text = s.config.backupStatus && await readFile(s.config.backupStatus, 'utf8').catch(() => null);
    if (!text) return { state: 'none', at: null };
    const { ok, at } = backupFile.parse(JSON.parse(text));
    const time = at === null ? null : at * 1000;
    return { state: !ok ? 'failed' : time === null || Date.now() - time > BACKUP_MAX_AGE ? 'late' : 'ok', at: time === null ? null : new Date(time).toISOString() };
  });

  app.get('/api/reminders', async (req, reply): Promise<ReminderStatus> => {
    const c = await requireOrg(s, req, reply, can.manageCompany);
    const [row] = await inOrg(s, c, (tx) => tx.execute<{ at: string | null }>(sql`select to_char(max(sent_at) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as at from reminders_sent where recipient = ''`));
    return { ready: s.mailer.enabled, lastRun: row!.at };
  });
  app.post('/api/reminders/test', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageCompany);
    if (!s.mailer.enabled) throw new AppError(409, 'mail_not_ready');
    await sendTest(s, c).catch((e) => { req.log.error(e); throw new AppError(502, 'mail_test_failed'); });
    return { ok: true };
  });

  app.patch('/api/company', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageCompany);
    const body = companySchema.parse(req.body);
    if (body.bceNumber) {
      body.bceNumber = normalizeBce(body.bceNumber, s.config.dev);
      if (!body.bceNumber) throw new AppError(400, 'invalid_bce');
    }
    if (!Object.keys(body).length) return { ok: true };
    await inOrg(s, c, async (tx) => {
      await tx.update(companies).set({ ...body, ...(body.consultationBody === undefined ? {} : { hasCppt: body.consultationBody && body.consultationBody === 'cppt' }) }).where(eq(companies.id, c.companyId));
      await audit(tx, c, 'update', 'company', c.companyId);
    });
    return { ok: true };
  });

  app.put('/api/company/logo', { bodyLimit: LOGO_MAX_BYTES }, async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageCompany);
    // L'image est réécrite en PNG : le type réel est vérifié, les métadonnées et tout contenu caché disparaissent.
    let png: Buffer;
    try {
      const image = sharp(req.body as Buffer, { limitInputPixels: 40_000_000 });
      if (!['png', 'jpeg', 'webp'].includes((await image.metadata()).format ?? '')) throw new Error('format');
      png = await image.rotate().resize(800, 800, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
    } catch { throw new AppError(400, 'invalid_image'); }
    const id = randomUUID();
    const storageKey = `${c.organizationId}/${id}`;
    await s.storage.put(storageKey, png);
    await inOrg(s, c, async (tx) => {
      await tx.insert(mediaFiles).values({
        id, organizationId: c.organizationId, companyId: c.companyId, entityType: 'company', entityId: c.companyId,
        storageKey, mimeType: 'image/png', sizeBytes: png.length, sha256: sha256(png), uploadStatus: 'stored',
      });
      await tx.update(companies).set({ logoMediaId: id }).where(eq(companies.id, c.companyId));
      await audit(tx, c, 'update', 'company_logo', id);
    });
    return { logoMediaId: id };
  });

  app.delete('/api/company/logo', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageCompany);
    await inOrg(s, c, async (tx) => {
      await tx.update(companies).set({ logoMediaId: null }).where(eq(companies.id, c.companyId));
      await audit(tx, c, 'delete', 'company_logo');
    });
    return { ok: true };
  });

  app.get('/api/company/logo/:id', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const { id } = idParam.parse(req.params);
    const [media] = await inOrg(s, c, (tx) => tx.select().from(mediaFiles).where(and(eq(mediaFiles.id, id), eq(mediaFiles.entityType, 'company'), eq(mediaFiles.uploadStatus, 'stored'))));
    if (!media?.storageKey) throw notFound();
    return reply.type(media.mimeType).header('cache-control', 'private, max-age=86400').send(await s.storage.get(media.storageKey));
  });

  app.get('/api/sites', async (req, reply): Promise<Site[]> => {
    const c = await requireOrg(s, req, reply);
    const ids = [...c.grants.keys()];
    if (c.scope === 'assigned' && !ids.length) return [];
    const rows = await inOrg(s, c, (tx) => tx.select().from(sites)
      .where(and(eq(sites.companyId, c.companyId), isNull(sites.deletedAt), c.scope === 'assigned' ? inArray(sites.id, ids) : undefined)).orderBy(byName(sites.name)));
    return rows.map(({ organizationId: _o, companyId: _c, createdAt: _a, deletedAt: _d, ...r }) => ({ ...r, canWrite: writable(c, r.id) }));
  });

  app.post('/api/sites', async (req, reply) => {
    const c = await requireOrg(s, req, reply, can.manageSites);
    if (c.scope !== 'all') throw forbidden();
    const body = siteSchema.parse(req.body);
    return inOrg(s, c, async (tx) => {
      const [row] = await tx.insert(sites).values({ ...body, organizationId: c.organizationId, companyId: c.companyId }).returning({ id: sites.id });
      await audit(tx, c, 'create', 'site', row!.id);
      return row;
    });
  });

  const editSite = (action: 'update' | 'delete') => async (req: Parameters<typeof requireOrg>[1], reply: Parameters<typeof requireOrg>[2]) => {
    const c = await requireOrg(s, req, reply, can.manageSites);
    const { id } = idParam.parse(req.params);
    if (c.scope === 'assigned' && !c.grants.has(id)) throw notFound();
    if (!writable(c, id)) throw forbidden();
    const values = action === 'delete' ? { deletedAt: new Date() } : siteSchema.parse(req.body);
    await inOrg(s, c, async (tx) => {
      const rows = await tx.update(sites).set(values).where(and(eq(sites.id, id), eq(sites.companyId, c.companyId), isNull(sites.deletedAt))).returning({ id: sites.id });
      if (!rows.length) throw notFound();
      await audit(tx, c, action, 'site', id);
    });
    return { ok: true };
  };
  app.put('/api/sites/:id', editSite('update'));
  app.delete('/api/sites/:id', editSite('delete'));

  app.post('/api/exports', async (req, reply) => {
    const { list } = exportLogSchema.parse(req.body);
    const c = await requireOrg(s, req, reply, list === 'members' ? can.manageMembers : undefined);
    await inOrg(s, c, (tx) => audit(tx, c, 'export', list));
    return { ok: true };
  });
}
