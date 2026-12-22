import type { NotificationList } from '@preveo/shared';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { inOrg, requireOrg, requireSession, type Services } from '../lib/context.ts';
import { AppError } from '../lib/errors.ts';
import { devicesOf, unreadOf } from '../lib/notifications.ts';
import { isPushEndpoint } from '../lib/push.ts';

const bytes = (n: number) => z.string().max(200).regex(/^[\w-]+={0,2}$/).refine((v) => Buffer.from(v, 'base64url').length === n);
const deviceSchema = z.object({ endpoint: z.string().max(1000).refine(isPushEndpoint), keys: z.object({ p256dh: bytes(65), auth: bytes(16) }) });

export function notificationRoutes(app: FastifyInstance, s: Services) {
  app.get('/api/notifications', async (req, reply): Promise<NotificationList> => {
    const c = await requireOrg(s, req, reply);
    return inOrg(s, c, async (tx) => {
      const rows = await tx.execute<{ id: string; title: string; detail: string; path: string; at: string; read: string | null }>(sql`select id, title, detail, path, to_json(created_at) #>> '{}' as at, to_json(read_at) #>> '{}' as read
        from notifications where user_id = ${c.userId}::uuid order by created_at desc, id limit 50`);
      return { unread: await unreadOf(tx, c.userId), items: rows.map((r) => ({ id: r.id, title: r.title, detail: r.detail, path: r.path, createdAt: r.at, readAt: r.read })), pushKey: c.session.shared ? null : s.push?.publicKey ?? null };
    });
  });

  /** Sans identifiant : tout est lu. */
  app.post('/api/notifications/read', async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const { id } = z.object({ id: z.uuid().optional() }).parse(req.body);
    await inOrg(s, c, (tx) => tx.execute(sql`update notifications set read_at = now() where user_id = ${c.userId}::uuid and read_at is null ${id ? sql`and id = ${id}::uuid` : sql``}`));
    return { ok: true };
  });

  app.put('/api/me/push', async (req, reply) => {
    const session = await requireSession(s, req, reply);
    // Ordinateur partagé : les notifications de l'un s'afficheraient chez l'autre.
    if (session.shared || !s.push) throw new AppError(409, 'push_unavailable');
    const { endpoint, keys } = deviceSchema.parse(req.body);
    await s.db.transaction(async (tx) => {
      // Le même navigateur peut avoir servi à une autre personne ou à une session précédente.
      await tx.execute(sql`delete from push_subscriptions where endpoint = ${endpoint} or session_id = ${session.id}::uuid`);
      await tx.execute(sql`insert into push_subscriptions (session_id, endpoint, p256dh, auth) values (${session.id}::uuid, ${endpoint}, ${keys.p256dh}, ${keys.auth}) on conflict do nothing`);
    });
    return { ok: true };
  });
  app.delete('/api/me/push', async (req, reply) => {
    const session = await requireSession(s, req, reply);
    await s.db.execute(sql`delete from push_subscriptions where session_id = ${session.id}::uuid`);
    return { ok: true };
  });
  app.post('/api/me/push/test', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (req, reply) => {
    const c = await requireOrg(s, req, reply);
    const [device] = await devicesOf(s, c.userId, c.session.id);
    if (!device || !s.push) throw new AppError(409, 'push_unavailable');
    const unread = await inOrg(s, c, (tx) => unreadOf(tx, c.userId));
    const sent = await s.push.send(device, { id: 'essai', title: 'Les notifications fonctionnent', body: 'Cet appareil vous préviendra des actions et des retards.', url: '/', unread }).catch((e) => { req.log.error(e); return 'failed' as const; });
    if (sent !== 'ok') throw new AppError(502, 'push_failed');
    return { ok: true };
  });
}
