import { mkdtempSync } from 'node:fs';
import { type AddressInfo, createServer, type Server } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addDays } from '@preveo/shared';
import type { FastifyInstance } from 'fastify';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, expect, inject, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect, withContext } from '../src/db/client.ts';
import { createOrganization } from '../src/db/create-organization.ts';
import { accessGrants, companies, organizationMembers, orgUnitMembers, orgUnits, sites, users } from '../src/db/schema.ts';
import type { Services } from '../src/lib/context.ts';
import { hashPassword } from '../src/lib/crypto.ts';
import { createMailer } from '../src/lib/mailer.ts';
import { remind, remindDue } from '../src/lib/reminders.ts';
import { insertRow } from '../src/lib/rows.ts';
import { diskStorage } from '../src/lib/storage.ts';

/* Un vrai échange SMTP, avec un serveur qui ne transmet rien. */
type Received = { to: string; subject: string; body: string };
const inbox: Received[] = [];
let mode: 'ok' | 'busy' = 'ok';
const decode = (v: string) => Buffer.from(v.replace(/=\r\n/g, '').replace(/=([0-9A-F]{2})/g, (_, h: string) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
const word = (v: string) => v.replace(/\r\n\s+/g, ' ').replace(/\?=\s+=\?/g, '?==?').replace(/=\?UTF-8\?([QB])\?(.*?)\?=/gi, (_, k: string, x: string) => (k.toUpperCase() === 'B' ? Buffer.from(x, 'base64').toString() : decode(x.replace(/_/g, ' '))));
const smtp: Server = createServer((socket) => {
  let to = '', data: string | null = null, rest = '';
  socket.write('220 essai\r\n');
  socket.on('error', () => { /* le client a raccroché */ });
  socket.on('data', (chunk) => {
    rest += chunk.toString('latin1');
    for (;;) {
      if (data !== null) {
        const end = rest.indexOf('\r\n.\r\n');
        if (end < 0) return;
        const raw = rest.slice(0, end); rest = rest.slice(end + 5); data = null;
        inbox.push({ to, subject: word(/^Subject: ([^]*?)\r\n(?!\s)/m.exec(raw)![1]!), body: decode(raw) });
        socket.write('250 ok\r\n');
        continue;
      }
      const end = rest.indexOf('\r\n');
      if (end < 0) return;
      const line = rest.slice(0, end); rest = rest.slice(end + 2);
      if (/^RCPT/i.test(line)) { to = /<(.*)>/.exec(line)![1]!; socket.write(mode === 'busy' ? '451 plus tard\r\n' : to.startsWith('inconnu') ? '550 inconnu\r\n' : '250 ok\r\n'); }
      else if (/^DATA/i.test(line)) { data = ''; socket.write('354 allez-y\r\n'); }
      else if (/^QUIT/i.test(line)) socket.end('221 au revoir\r\n');
      else socket.write('250 ok\r\n');
    }
  });
});

const ORIGIN = 'http://localhost:8088', PASSWORD = 'phrase-de-test-2027', MONDAY = '2027-03-01';
let conn: ReturnType<typeof connect>, app: FastifyInstance, s: Services, org: Awaited<ReturnType<typeof createOrganization>>, ip = 1;
const id: Record<string, string> = {}, errors: unknown[] = [];
const mail = (n: string) => `${n}@rappel.exemple.test`;
const run = (day: string) => { inbox.length = 0; return remind(s, org.organizationId, day, (e) => errors.push(e)); };
const got = () => inbox.map((m) => m.to.split('@')[0]).sort();
const letter = (n: string) => inbox.find((m) => m.to === mail(n))!;
const asOrg = <T>(fn: Parameters<typeof withContext<T>>[2]) => withContext(conn.db, { organizationId: org.organizationId }, fn);
const action = (v: object) => asOrg((tx) => insertRow(tx, org, 'actions', { title: 'Réparer la rampe', status: 'open', priority: 'medium', codeBooks: [], siteId: id.nord, ...v }));
async function as(n: string) {
  const headers = { origin: ORIGIN, cookie: '' }, remoteAddress = `10.9.0.${ip++}`;
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', headers, remoteAddress, payload: { email: mail(n), password: PASSWORD } });
  headers.cookie = `preveo_session=${r.cookies.find((c) => c.name === 'preveo_session')!.value}`;
  return (method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: object) => app.inject({ method, url, headers, remoteAddress, ...(payload ? { payload } : {}) });
}

beforeAll(async () => {
  await new Promise<void>((done) => smtp.listen(0, '127.0.0.1', done));
  conn = connect(inject('appUrl'));
  const config = { adminCodeRequired: false, dev: true, port: 0, origin: ORIGIN, secureCookie: false, databaseUrl: '', key: Buffer.alloc(32, 7), mediaDir: '', smtpUrl: `smtp://127.0.0.1:${(smtp.address() as AddressInfo).port}`, mailFrom: 'Prévéo <no-reply@exemple.test>' };
  s = { config, db: conn.db, mailer: createMailer(config, () => { /* rien */ }), storage: diskStorage(mkdtempSync(join(tmpdir(), 'preveo-'))) };
  app = await buildApp(s);
  const passwordHash = await hashPassword(PASSWORD);
  for (const n of ['admin', 'worker', 'chief', 'director', 'north']) id[n] = (await conn.db.insert(users).values({ email: mail(n), fullName: n, passwordHash }).returning())[0]!.id;
  org = await createOrganization(conn.db, { name: 'Rappels & Fils', adminUserId: id.admin! });
  const o = { organizationId: org.organizationId }, base = { ...o, companyId: org.companyId };
  await asOrg(async (tx) => {
    const [a, b] = await tx.insert(sites).values([{ ...base, name: 'Nord', siteType: 'atelier' }, { ...base, name: 'Sud', siteType: 'atelier' }]).returning();
    id.nord = a!.id; id.sud = b!.id;
    await tx.insert(organizationMembers).values([{ ...o, userId: id.worker!, role: 'contributor', scope: 'all' }, { ...o, userId: id.chief!, role: 'contributor', scope: 'all' }, { ...o, userId: id.director!, role: 'reader', scope: 'all' }, { ...o, userId: id.north!, role: 'editor', scope: 'assigned' }]);
    await tx.insert(accessGrants).values({ ...base, userId: id.north!, siteId: id.nord!, permission: 'write' });
    const [top] = await tx.insert(orgUnits).values({ ...base, name: 'Production', kind: 'department', parentId: org.rootId, managerUserId: id.director! }).returning();
    const [team] = await tx.insert(orgUnits).values({ ...base, name: 'Atelier', kind: 'team', parentId: top!.id, managerUserId: id.chief! }).returning();
    await tx.insert(orgUnitMembers).values({ ...base, unitId: team!.id, userId: id.worker! });
  });
});
beforeEach(() => { mode = 'ok'; });
afterAll(async () => { await app.close(); await conn.close(); await new Promise((done) => smtp.close(done)); });

test('une action : 7 jours avant, dès le retard, chaque lundi, puis remontée une seule fois par niveau', async () => {
  const due = addDays(MONDAY, 10); // jeudi 11 mars
  await action({ assigneeUserId: id.worker, dueDate: due, title: 'Réparer <b>la rampe</b>' });
  await action({ assigneeUserId: id.worker, dueDate: due, title: 'Déjà close', status: 'cancelled', closedAt: '2027-02-01T10:00:00Z' });
  expect(await run(MONDAY)).toEqual({ sent: 0, failed: 0 });
  await run(addDays(MONDAY, 3)); expect(got()).toEqual(['worker']);
  expect(letter('worker').subject).toBe('Prévention : 1 point à suivre');
  expect(letter('worker').body).toContain('Nord · pour le 11/03/2027');
  expect(letter('worker').body).toContain('Réparer &#60;b&#62;la rampe');
  expect(letter('worker').body).not.toContain('Déjà close');
  // Deux passages le même jour, ou deux serveurs à la fois : rien de plus.
  await run(addDays(MONDAY, 3)); expect(got()).toEqual([]);
  await run(addDays(MONDAY, 4)); expect(got()).toEqual([]);
  await Promise.all([run(addDays(due, 1)), remind(s, org.organizationId, addDays(due, 1), (e) => errors.push(e))]);
  expect(got()).toEqual(['worker']); expect(letter('worker').subject).toContain('dont 1 en retard');
  await run(addDays(due, 4)); expect(got()).toEqual(['worker']); // lundi 15
  await run(addDays(due, 7)); expect(got()).toEqual(['chief']);  // 7 jours de retard
  expect(letter('chief').body).toContain('worker');
  await run(addDays(due, 8)); expect(got()).toEqual([]);
  await run(addDays(due, 11)); expect(got()).toEqual(['worker']); // lundi 22 : le chef n'est pas prévenu deux fois
  await run(addDays(due, 14)); expect(got()).toEqual(['director']);
});

test("personne sans compte : prévenue seulement si l'entreprise le veut, et jamais avec un lien vers l'app", async () => {
  const day = '2027-05-03';
  await action({ assigneeName: 'Alex P.', assigneeEmail: 'alex@dehors.exemple.test', dueDate: day, title: 'Remplacer le garde-corps', siteId: id.sud });
  await run(day);
  expect(got()).toContain('admin'); expect(got()).not.toContain('alex');
  expect(got()).not.toContain('north'); // site Sud : pas ses droits
  await asOrg((tx) => tx.update(companies).set({ remindersExternal: true }).where(eq(companies.id, org.companyId)));
  await run(addDays(day, 1));
  const m = inbox.find((x) => x.to === 'alex@dehors.exemple.test')!;
  expect(m.body).toContain('Remplacer le garde-corps'); expect(m.body).not.toContain(ORIGIN);
});

test("envoi impossible : réessayé sans doublon ; adresse inconnue : n'empêche pas les autres", async () => {
  const day = '2027-06-07';
  await asOrg((tx) => tx.update(companies).set({ escalateAfterDays: null, remindersExternal: true }).where(eq(companies.id, org.companyId)));
  await action({ assigneeUserId: id.chief, dueDate: day });
  await action({ assigneeName: 'X', assigneeEmail: 'inconnu@dehors.exemple.test', dueDate: day });
  mode = 'busy';
  expect(await run(day)).toMatchObject({ sent: 0 }); expect(got()).toEqual([]);
  mode = 'ok';
  expect((await run(day)).failed).toBe(0); expect(got()).toContain('chief');
  await run(day); expect(got()).toEqual([]);
});

test('réglages : administrateur seulement, essai envoyé à soi-même, chacun peut couper ses rappels', async () => {
  const admin = await as('admin'), chief = await as('chief');
  const todo = async () => (await conn.db.execute<{ id: string }>('select id from organizations_to_remind() as id')).map((r) => r.id);
  expect(await todo()).not.toContain(org.organizationId); // rien ne part sans accord
  expect((await admin('PATCH', '/api/company', { remindersEnabled: true })).statusCode).toBe(200);
  expect(await todo()).toContain(org.organizationId);
  expect((await admin('GET', '/api/reminders')).json()).toMatchObject({ ready: true, lastRun: expect.stringMatching(/Z$/) });
  for (const [m, u] of [['GET', '/api/reminders'], ['POST', '/api/reminders/test']] as const) expect((await chief(m, u)).statusCode).toBe(403);
  inbox.length = 0;
  expect((await admin('POST', '/api/reminders/test')).statusCode).toBe(200); expect(got()).toEqual(['admin']);
  mode = 'busy';
  expect((await admin('POST', '/api/reminders/test')).json().error.code).toBe('mail_test_failed');
  mode = 'ok';
  expect((await chief('PUT', '/api/me/reminders', { reminders: false })).statusCode).toBe(200);
  expect((await chief('GET', '/api/me')).json().reminders).toBe(false);
  await action({ assigneeUserId: id.chief, dueDate: '2027-09-06' });
  await run('2027-09-06'); expect(got()).not.toContain('chief');
});

test("déclenchement : ni la nuit, ni le week-end, ni sans accord ; une heure d'attente après un échec", async () => {
  const retry = new Map<string, number>(), at = (day: number, h: number, m = 0) => { inbox.length = 0; return remindDue(s, new Date(2027, 9, day, h, m), retry, (e) => errors.push(e)); };
  const allow = (remindersEnabled: boolean) => asOrg((tx) => tx.update(companies).set({ remindersEnabled }).where(eq(companies.id, org.companyId)));
  await action({ assigneeUserId: id.worker, dueDate: '2027-10-01' }); // vendredi ; le samedi est le 2
  await allow(true);
  await at(2, 9); expect(got()).toEqual([]);
  await at(4, 6, 59); expect(got()).toEqual([]);
  await allow(false); await at(4, 7); expect(got()).toEqual([]); await allow(true);
  mode = 'busy'; await at(4, 7); mode = 'ok';
  await at(4, 7, 30); expect(got()).toEqual([]);
  await at(4, 8, 1); expect(got()).toContain('worker');
  await at(4, 9, 30); expect(got()).toEqual([]);
});
