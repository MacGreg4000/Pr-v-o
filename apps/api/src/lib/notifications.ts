import type { Action, Notification } from '@preveo/shared';
import { sql } from 'drizzle-orm';
import { type Tx, withContext } from '../db/client.ts';
import type { OrgContext, Services } from './context.ts';
import type { Device } from './push.ts';

export type Notice = { userId: string; title: string; detail: string; path: string };
export type Stored = Notification & { userId: string };
const KEEP_DAYS = 90;
export const frenchDay = (iso: string) => iso.split('-').reverse().join('/');

/** Ce qu'un changement d'action apprend à quelqu'un d'autre que son auteur. */
export async function actionNotices(tx: Tx, c: OrgContext, id: string, before: Pick<Action, 'assigneeUserId' | 'status'> | null, after: Pick<Action, 'assigneeUserId' | 'status' | 'title' | 'dueDate'>): Promise<Notice[]> {
  const open = after.status === 'open' || after.status === 'in_progress', path = `/actions?fiche=${id}`;
  if (open && after.assigneeUserId && after.assigneeUserId !== before?.assigneeUserId && after.assigneeUserId !== c.userId)
    return [{ userId: after.assigneeUserId, title: 'Une action vous est confiée', detail: [after.title, after.dueDate && `pour le ${frenchDay(after.dueDate)}`].filter(Boolean).join(' · '), path }];
  if (after.status === 'done' && before && before.status !== 'done') {
    const [author] = await tx.execute<{ user_id: string }>(sql`select user_id from audit_logs where entity_type = 'actions' and entity_id = ${id}::uuid and action = 'create' and user_id is not null limit 1`);
    if (author && author.user_id !== c.userId) return [{ userId: author.user_id, title: 'Action terminée', detail: `${after.title} · par ${c.session.user.fullName}`, path }];
  }
  return [];
}

/** Seuls les membres actuels sont prévenus. */
export async function store(tx: Tx, organizationId: string, notices: Notice[]): Promise<Stored[]> {
  if (!notices.length) return [];
  const rows = await tx.execute<{ id: string; user_id: string; title: string; detail: string; path: string; at: string }>(sql`insert into notifications (organization_id, user_id, title, detail, path)
    select m.organization_id, m.user_id, n.title, n.detail, n.path from jsonb_to_recordset(${JSON.stringify(notices)}::text::jsonb) as n("userId" uuid, title text, detail text, path text)
    join organization_members m on m.user_id = n."userId" and m.organization_id = ${organizationId}::uuid and m.revoked_at is null
    returning id, user_id, title, detail, path, to_json(created_at) #>> '{}' as at`);
  return rows.map((r) => ({ id: r.id, userId: r.user_id, title: r.title, detail: r.detail, path: r.path, createdAt: r.at, readAt: null }));
}

export const unreadOf = async (tx: Tx, userId: string) => (await tx.execute<{ n: number }>(sql`select count(*)::int as n from notifications where user_id = ${userId}::uuid and read_at is null`))[0]!.n;
/** Appareils encore connectés de cette personne. */
export const devicesOf = (s: Services, userId: string, sessionId?: string) => s.db.execute<Device>(sql`select p.endpoint, p.p256dh, p.auth from push_subscriptions p join sessions s on s.id = p.session_id
  where s.user_id = ${userId}::uuid and s.revoked_at is null and s.expires_at > now() ${sessionId ? sql`and s.id = ${sessionId}::uuid` : sql``}`);

/** Un seul signal par personne et par appareil, même pour plusieurs nouveautés. À appeler une fois la base à jour. */
export async function deliver(s: Services, organizationId: string, stored: Stored[], log: (e: unknown, m: string) => void) {
  const pusher = s.push;
  if (!pusher || !stored.length) return;
  for (const [userId, list] of Map.groupBy(stored, (n) => n.userId)) try {
    const devices = await devicesOf(s, userId);
    if (!devices.length) continue;
    const unread = await withContext(s.db, { organizationId }, (tx) => unreadOf(tx, userId));
    const one = list.length === 1 ? list[0]! : null;
    const url = new URL(one?.path ?? '/?cloche=1', s.config.origin);
    url.searchParams.set('org', organizationId);
    if (one) url.searchParams.set('lue', one.id);
    const message = { id: list[0]!.id, title: one?.title ?? `${list.length} nouveautés`, body: one?.detail ?? list.slice(0, 3).map((n) => `${n.title} : ${n.detail}`).join('\n'), url: url.pathname + url.search, unread };
    await Promise.all(devices.map(async (d) => {
      try { if (await pusher.send(d, message) === 'gone') await s.db.execute(sql`delete from push_subscriptions where endpoint = ${d.endpoint}`); } catch (e) { log(e, 'Notification non envoyée'); }
    }));
  } catch (e) { log(e, 'Notifications interrompues'); }
}

export const forgetOld = (tx: Tx) => tx.execute(sql`delete from notifications where created_at < now() - make_interval(days => ${KEEP_DAYS})`);
