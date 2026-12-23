import { createDecipheriv, createECDH, createPublicKey, hkdfSync, randomBytes, randomUUID as uuid, verify } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtempSync } from 'node:fs';
import https from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { NotificationList } from '@preveo/shared';
import type { FastifyInstance } from 'fastify';
import { and, eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, inject, test, vi } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect, withContext } from '../src/db/client.ts';
import { createOrganization } from '../src/db/create-organization.ts';
import { organizationMembers, users } from '../src/db/schema.ts';
import type { Services } from '../src/lib/context.ts';
import { hashPassword } from '../src/lib/crypto.ts';
import { createPusher, isPushEndpoint, type PushMessage } from '../src/lib/push.ts';
import { notifyDay } from '../src/lib/reminders.ts';
import { diskStorage } from '../src/lib/storage.ts';

const ORIGIN = 'http://localhost:8088', PASSWORD = 'phrase-de-test-2027', DAY = '2027-03-01';
const sent: { endpoint: string; message: PushMessage }[] = [], errors: unknown[] = [];
let answer: 'ok' | 'gone' | 'error' = 'ok';
let conn: ReturnType<typeof connect>, app: FastifyInstance, s: Services, org: Awaited<ReturnType<typeof createOrganization>>, other: typeof org, ip = 1;
const id: Record<string, string> = {}, mail = (n: string) => `${n}@cloche.exemple.test`;
type Client = Awaited<ReturnType<typeof as>>;
let admin: Client, worker: Client, stranger: Client;

async function as(n: string, sharedDevice = false) {
  const headers = { origin: ORIGIN, cookie: '' }, remoteAddress = `10.8.0.${ip++}`;
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', headers, remoteAddress, payload: { email: mail(n), password: PASSWORD, sharedDevice } });
  headers.cookie = `preveo_session=${r.cookies.find((c) => c.name === 'preveo_session')!.value}`;
  const call = async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, payload?: object) => { const x = await app.inject({ method, url, headers, remoteAddress, ...(payload ? { payload } : {}) }); return { status: x.statusCode, body: x.json(), code: x.json().error?.code as string | undefined }; };
  const client = uuid();
  return {
    call, bell: async () => (await call('GET', '/api/notifications')).body as NotificationList,
    write: async (rowId: string, base: number | null, changes: object, mutation = uuid()) => (await call('POST', '/api/sync', { clientId: client, mutations: [{ id: mutation, entity: 'actions', rowId, base, op: 'write', changes }] })).body.results[0],
  };
}
const device = (host = 'fcm.googleapis.com') => { const e = createECDH('prime256v1'); e.generateKeys(); return { endpoint: `https://${host}/${uuid()}`, keys: { p256dh: e.getPublicKey('base64url'), auth: randomBytes(16).toString('base64url') } }; };
const draft = (v: object = {}) => ({ title: 'Réparer la rampe', status: 'open', priority: 'medium', codeBooks: [], siteId: null, ...v });

beforeAll(async () => {
  conn = connect(inject('appUrl'));
  const config = { adminCodeRequired: false, dev: true, port: 0, origin: ORIGIN, secureCookie: false, databaseUrl: '', key: Buffer.alloc(32, 7), mediaDir: '', smtpUrl: null, mailFrom: 'x' };
  s = { config, db: conn.db, mailer: { enabled: false, async send() { throw new Error('aucun e-mail attendu'); } }, storage: diskStorage(mkdtempSync(join(tmpdir(), 'preveo-'))),
    push: { publicKey: 'cle', async send(d, message) { if (answer === 'error') throw new Error('panne'); sent.push({ endpoint: d.endpoint, message }); return answer; } } };
  app = await buildApp(s);
  const passwordHash = await hashPassword(PASSWORD);
  for (const n of ['admin', 'worker', 'stranger']) id[n] = (await conn.db.insert(users).values({ email: mail(n), fullName: n, passwordHash }).returning())[0]!.id;
  org = await createOrganization(conn.db, { name: 'Cloche', adminUserId: id.admin! });
  // Le test des rappels, lancé en parallèle sur la même base, simule des matins d'octobre 2027 pour toutes les entreprises : celle-ci les a déjà vus.
  await withContext(conn.db, { organizationId: org.organizationId }, (tx) => tx.execute(sql`insert into reminders_sent (organization_id, recipient, key) select ${org.organizationId}::uuid, 'app', 'passage/' || to_char(d, 'YYYY-MM-DD') from generate_series('2027-10-01'::date, '2027-10-31', '1 day') d`));
  other = await createOrganization(conn.db, { name: 'Ailleurs', adminUserId: id.stranger! });
  await withContext(conn.db, { organizationId: org.organizationId }, (tx) => tx.insert(organizationMembers).values({ organizationId: org.organizationId, userId: id.worker!, role: 'contributor', scope: 'all' }));
  [admin, worker, stranger] = [await as('admin'), await as('worker'), await as('stranger')];
});
beforeEach(() => { sent.length = 0; answer = 'ok'; });
afterAll(async () => { await app.close(); await conn.close(); });

test("adresses acceptées : seulement les services de notification des navigateurs", () => {
  for (const ok of ['https://fcm.googleapis.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-db5p.notify.windows.com/w/?token=x']) expect(isPushEndpoint(ok), ok).toBe(true);
  for (const no of ['http://fcm.googleapis.com/x', 'https://127.0.0.1/x', 'https://db:5432/', 'https://fcm.googleapis.com.exemple.test/x', 'https://fcm.googleapis.com:8443/x', 'https://a@fcm.googleapis.com/x', 'https://exemple.test/?fcm.googleapis.com', 'x']) expect(isPushEndpoint(no), no).toBe(false);
});

test('clé du serveur : stable, valable, et différente pour une autre installation', () => {
  const of = (n: number) => createPusher({ key: Buffer.alloc(32, n), origin: 'https://preveo.exemple.test' }).publicKey;
  expect(of(1)).toBe(of(1)); expect(of(1)).not.toBe(of(2)); expect(Buffer.from(of(1), 'base64url')).toHaveLength(65);
});

test('message réel : illisible pour le service, lisible par l\'appareil, signature réutilisée', async () => {
  const calls: { host: string; headers: Record<string, string>; body: Buffer }[] = [];
  let status = 201;
  const spy = vi.spyOn(https, 'request').mockImplementation(((o: { hostname: string; headers: Record<string, string> }, done: (r: EventEmitter) => void) => Object.assign(new EventEmitter(), {
    write: (body: Buffer) => calls.push({ host: o.hostname, headers: o.headers, body }),
    end: () => { const r = Object.assign(new EventEmitter(), { statusCode: status, headers: {} }); done(r); r.emit('end'); },
  })) as unknown as typeof https.request);
  try {
    const mine = createECDH('prime256v1'), auth = randomBytes(16); mine.generateKeys();
    const pusher = createPusher({ key: Buffer.alloc(32, 3), origin: 'https://preveo.exemple.test' });
    const target = { endpoint: 'https://web.push.apple.com/abc', p256dh: mine.getPublicKey('base64url'), auth: auth.toString('base64url') };
    const message = { id: '1', title: 'Échelle à contrôler', body: 'Atelier', url: '/', unread: 2 };
    expect(await pusher.send(target, message)).toBe('ok'); await pusher.send(target, message);
    const { host, headers, body } = calls[0]!;
    expect(host).toBe('web.push.apple.com'); expect(headers['Content-Encoding']).toBe('aes128gcm'); expect(body.includes('chelle')).toBe(false);
    // RFC 8291 : sel, taille, clé de l'expéditeur, puis contenu chiffré.
    const salt = body.subarray(0, 16), sender = body.subarray(21, 21 + body[20]!), data = body.subarray(21 + body[20]!);
    const ikm = Buffer.from(hkdfSync('sha256', mine.computeSecret(sender), auth, Buffer.concat([Buffer.from('WebPush: info\0'), mine.getPublicKey(), sender]), 32));
    const d = createDecipheriv('aes-128-gcm', Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: aes128gcm\0', 16)), Buffer.from(hkdfSync('sha256', ikm, salt, 'Content-Encoding: nonce\0', 12)));
    d.setAuthTag(data.subarray(-16));
    const plain = Buffer.concat([d.update(data.subarray(0, -16)), d.final()]).toString();
    expect(JSON.parse(plain.slice(0, plain.lastIndexOf('}') + 1))).toEqual(message);
    const [, jwt, k] = /^vapid t=(.+?), ?k=(.+)$/.exec(headers.Authorization!)!, [h, p, signature] = jwt!.split('.'), point = Buffer.from(k!, 'base64url');
    expect(k).toBe(pusher.publicKey); expect(calls[1]!.headers.Authorization).toBe(headers.Authorization);
    expect(JSON.parse(Buffer.from(p!, 'base64url').toString())).toMatchObject({ aud: 'https://web.push.apple.com', sub: 'https://preveo.exemple.test' });
    const key = createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url') } });
    expect(verify('sha256', Buffer.from(`${h}.${p}`), { key, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature!, 'base64url'))).toBe(true);
    status = 410; expect(await pusher.send(target, message)).toBe('gone');
    status = 500; await expect(pusher.send(target, message)).rejects.toThrow('refusée par web.push.apple.com (500)');
  } finally { spy.mockRestore(); }
});

test("action confiée puis terminée : l'autre personne est prévenue, une seule fois, jamais l'auteur", async () => {
  expect((await worker.call('PUT', '/api/me/push', device())).status).toBe(200);
  const a = uuid(), m = uuid(), body = draft({ assigneeUserId: id.worker, dueDate: '2027-04-02' });
  await admin.write(a, null, body, m); await admin.write(a, null, body, m); // renvoi après une réponse perdue
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  expect(sent[0]!.message).toMatchObject({ title: 'Une action vous est confiée', body: 'Réparer la rampe · pour le 02/04/2027', unread: 1 });
  expect(sent[0]!.message.url).toMatch(new RegExp(`^/actions\\?fiche=${a}&org=${org.organizationId}&lue=`));
  const { items, unread } = await worker.bell();
  expect(unread).toBe(1); expect(items).toHaveLength(1);
  expect((await admin.bell()).items).toEqual([]);
  await admin.write(a, 1, { title: 'Réparer la rampe du quai' }); // simple retouche : pas de signal
  expect((await worker.write(a, 2, { status: 'done', closureNote: 'Fait' })).status, 'clôture').toBe('ok');
  expect((await admin.bell()).items).toMatchObject([{ title: 'Action terminée', detail: 'Réparer la rampe du quai · par worker', path: `/actions?fiche=${a}` }]);
  expect((await worker.bell()).items).toHaveLength(1);
  await admin.write(uuid(), null, draft({ assigneeUserId: id.admin })); // à soi-même
  expect((await admin.bell()).items).toHaveLength(1);
});

test('chacun ne voit et ne marque que les siennes', async () => {
  const [n] = (await worker.bell()).items;
  for (const x of [admin, stranger]) expect((await x.call('POST', '/api/notifications/read', { id: n!.id })).status).toBe(200);
  expect((await worker.bell()).unread).toBe(1);
  expect((await stranger.bell()).items).toEqual([]);
  // Hors membre : rien n'est créé, même si l'identifiant est connu.
  await admin.write(uuid(), null, draft({ assigneeUserId: id.stranger }));
  expect((await stranger.bell()).items).toEqual([]);
  await worker.call('POST', '/api/notifications/read', { id: n!.id });
  expect((await worker.bell()).items[0]!.readAt).not.toBeNull(); expect((await worker.bell()).unread).toBe(0);
  await admin.call('POST', '/api/notifications/read', {}); expect((await admin.bell()).unread).toBe(0);
});

test('appareils : refusé si partagé ou adresse libre, oublié à la déconnexion ou quand il ne répond plus', async () => {
  const shared = await as('worker', true);
  expect((await shared.bell()).pushKey).toBeNull(); expect((await worker.bell()).pushKey).toBe('cle');
  expect((await shared.call('PUT', '/api/me/push', device())).code).toBe('push_unavailable');
  expect((await worker.call('PUT', '/api/me/push', { ...device(), endpoint: 'https://127.0.0.1/x' })).status).toBe(400);
  const count = async () => (await conn.db.execute('select 1 from push_subscriptions')).length;
  const tell = async () => { sent.length = 0; await admin.write(uuid(), null, draft({ assigneeUserId: id.worker })); await new Promise((r) => setTimeout(r, 150)); return sent.length; };
  expect((await worker.call('POST', '/api/me/push/test')).status).toBe(200);
  answer = 'error'; expect((await worker.call('POST', '/api/me/push/test')).code).toBe('push_failed'); expect(await tell()).toBe(0); expect(await count()).toBe(1);
  answer = 'ok';
  // Le même navigateur passe à une autre personne : la première n'y est plus prévenue.
  const same = device();
  await worker.call('PUT', '/api/me/push', same); expect(await count()).toBe(1); expect(await tell()).toBe(1);
  await stranger.call('PUT', '/api/me/push', same); expect(await count()).toBe(1); expect(await tell()).toBe(0);
  const phone = await as('worker'); await phone.call('PUT', '/api/me/push', device()); expect(await tell()).toBe(1);
  await phone.call('POST', '/api/auth/logout'); expect(await tell()).toBe(0);
  await worker.call('PUT', '/api/me/push', device()); answer = 'gone'; await tell(); await vi.waitFor(async () => expect((await worker.call('POST', '/api/me/push/test')).code).toBe('push_unavailable'));
});

test("passage du jour sans serveur d'e-mail : une ligne par rubrique, un seul signal, pas de doublon", async () => {
  await admin.call('POST', '/api/notifications/read', {}); await worker.call('POST', '/api/notifications/read', {});
  await worker.call('PUT', '/api/me/push', device());
  for (const title of ['A', 'B']) await admin.write(uuid(), null, draft({ title, assigneeUserId: id.worker, dueDate: '2027-02-26' }));
  await vi.waitFor(() => expect(sent).toHaveLength(2)); sent.length = 0;
  // Couper les e-mails ne coupe pas la clochette.
  await worker.call('PUT', '/api/me/reminders', { reminders: false });
  const pass = () => notifyDay(s, org.organizationId, DAY, (e) => errors.push(e));
  await Promise.all([pass(), pass()]); await pass();
  const mine = (await worker.bell()).items.filter((n) => n.title === 'Vos actions');
  expect(mine).toMatchObject([{ detail: '2 points à suivre, dont 2 en retard', path: '/actions?miennes' }]);
  expect(sent).toHaveLength(1);
  // Une personne retirée ne reçoit plus rien.
  await withContext(conn.db, { organizationId: org.organizationId }, (tx) => tx.update(organizationMembers).set({ revokedAt: new Date() }).where(and(eq(organizationMembers.organizationId, org.organizationId), eq(organizationMembers.userId, id.worker!))));
  sent.length = 0; await admin.write(uuid(), null, draft({ assigneeUserId: id.worker })); await new Promise((r) => setTimeout(r, 150));
  expect(sent).toEqual([]); expect(errors).toEqual([]); expect(other.organizationId).not.toBe(org.organizationId);
});
