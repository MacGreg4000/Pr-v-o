import { MEDIA_ENTITIES, syncPushSchema } from '@preveo/shared';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { z } from 'zod';
import { audit, inOrg, requireOrg, type Services } from '../lib/context.ts';
import { sha256 } from '../lib/crypto.ts';
import { AppError, notFound } from '../lib/errors.ts';
import { deliver, type Stored } from '../lib/notifications.ts';
import { insertRow, selectRows } from '../lib/rows.ts';
import { applyMutation, managedUsers, mediaParent, pull, push, visibility } from '../lib/sync.ts';

const idParam = z.object({ id: z.uuid() });
export const MEDIA_MAX_BYTES = 25 * 1024 * 1024;

export function syncRoutes(app: FastifyInstance, s: Services) {
  app.addContentTypeParser('application/pdf', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));

  app.get('/api/sync', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const q = z.object({ since: z.coerce.number().int().min(0).default(0), key: z.string().max(40).optional() }).parse(req.query);
    return pull(s, c, q.since, q.key ?? null);
  });

  app.post('/api/sync', { bodyLimit: 5 * 1024 * 1024 }, async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const { clientId, mutations } = syncPushSchema.parse(req.body);
    const results = [], stored: Stored[] = [];
    for (const m of mutations) results.push(await push(s, c, clientId, m, stored));
    // L'appareil n'attend pas les services de notification.
    void deliver(s, c.organizationId, stored, (e, message) => req.log.error(e, message));
    return { results };
  });

  app.post('/api/sync/conflicts/:id', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const { id } = idParam.parse(req.params);
    const { apply } = z.object({ apply: z.boolean() }).parse(req.body);
    await inOrg(s, c, async (tx) => {
      const [k] = await selectRows(tx, 'syncConflicts', sql`t.id = ${id}::uuid and t.user_id = ${c.userId} and t.resolved_at is null`, sql`for update`);
      if (!k) throw notFound();
      if (apply) {
        const { deleted, ...changes } = k.rejectedValues;
        // Base inconnue = dernière version : la personne vient de voir les deux valeurs et a choisi.
        await applyMutation(tx, c, null, { entity: k.tableName as 'visits', rowId: k.rowId, base: null, op: deleted ? 'delete' : 'write', changes });
      }
      await tx.execute(sql`update sync_conflicts set resolution = ${apply ? 'applied_incoming' : 'kept_server'}, resolved_at = now(), deleted_at = now() where id = ${id}::uuid`);
    });
    return { ok: true };
  });

  app.put('/api/media/:id', { bodyLimit: MEDIA_MAX_BYTES }, async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const { id } = idParam.parse(req.params);
    const q = z.object({ entityType: z.enum(MEDIA_ENTITIES), entityId: z.uuid(), caption: z.string().max(500).optional() }).parse(req.query);
    if (!Buffer.isBuffer(req.body) || !req.body.length) throw new AppError(400, 'invalid_file');
    const exists = await inOrg(s, c, async (tx) => {
      const [m] = await selectRows(tx, 'mediaFiles', sql`t.id = ${id}::uuid`);
      if (!m) await mediaParent(tx, c, q.entityType, q.entityId);
      else if (m.entityId !== q.entityId) throw notFound();
      return Boolean(m);
    });
    if (exists) return { ok: true }; // Renvoi après une réponse perdue.
    let data = req.body, mimeType = 'application/pdf';
    if (req.headers['content-type']?.startsWith('application/pdf')) {
      if (data.subarray(0, 5).toString('latin1') !== '%PDF-') throw new AppError(400, 'invalid_file');
    } else {
      // Réécrite par le serveur : le type est vérifié, la position GPS et les autres métadonnées disparaissent.
      try {
        const image = sharp(data, { limitInputPixels: 60_000_000 });
        const { format } = await image.metadata();
        if (!['png', 'jpeg', 'webp'].includes(format ?? '')) throw new Error('format');
        const resized = image.rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true });
        data = format === 'png' ? await resized.png().toBuffer() : await resized.jpeg({ quality: 82 }).toBuffer();
        mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
      } catch { throw new AppError(400, 'invalid_image'); }
    }
    const storageKey = `${c.organizationId}/${id}`;
    await s.storage.put(storageKey, data);
    await inOrg(s, c, async (tx) => {
      await mediaParent(tx, c, q.entityType, q.entityId);
      await insertRow(tx, c, 'mediaFiles', { id, entityType: q.entityType, entityId: q.entityId, caption: q.caption ?? null, storageKey, mimeType, sizeBytes: data.length, sha256: sha256(data), uploadStatus: 'stored' });
      await audit(tx, c, 'create', 'media_files', id);
    });
    return { ok: true };
  });

  app.get('/api/media/:id', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const { id } = idParam.parse(req.params);
    const media = await inOrg(s, c, async (tx) => {
      const visible = visibility(c, await managedUsers(tx, c), -1).mediaFiles;
      const [m] = await tx.execute<{ storage_key: string; mime_type: string }>(sql`select t.storage_key, t.mime_type from media_files t where t.id = ${id}::uuid and t.deleted_at is null and ${visible}`);
      return m;
    });
    if (!media) throw notFound();
    return reply.type(media.mime_type).header('cache-control', 'private, max-age=86400').header('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'").send(await s.storage.get(media.storage_key));
  });

  app.get('/api/dashboard', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const [row] = await inOrg(s, c, (tx) => tx.execute<{ blocks: unknown }>(sql`select blocks from dashboard_preferences where user_id = ${c.userId}`));
    return { blocks: row?.blocks ?? null };
  });
  app.put('/api/dashboard', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const { blocks } = z.object({ blocks: z.array(z.strictObject({ key: z.string().max(40), visible: z.boolean() })).max(30).nullable() }).parse(req.body);
    await inOrg(s, c, (tx) => (blocks
      ? tx.execute(sql`insert into dashboard_preferences (organization_id, user_id, blocks) values (${c.organizationId}, ${c.userId}, ${JSON.stringify(blocks)}::text::jsonb) on conflict (organization_id, user_id) do update set blocks = excluded.blocks, updated_at = now()`)
      : tx.execute(sql`delete from dashboard_preferences where user_id = ${c.userId}`)));
    return { ok: true };
  });
}
