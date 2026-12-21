import { readFileSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect, withContext } from '../src/db/client.ts';
import { createOrganization } from '../src/db/create-organization.ts';
import { organizationMembers, sites, users } from '../src/db/schema.ts';
import { hashPassword } from '../src/lib/crypto.ts';
import { diskStorage } from '../src/lib/storage.ts';

const ORIGIN = 'http://localhost:8088', PASSWORD = 'phrase-de-test-2027';
const FILE = readFileSync(join(import.meta.dirname, 'fixtures/import-exemple.md'), 'utf8');
let app: FastifyInstance, conn: ReturnType<typeof connect>, admin = '', editor = '', existingSite = '';

const login = async (email: string) => {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin: ORIGIN }, remoteAddress: `10.3.0.${email.length}`, payload: { email, password: PASSWORD } });
  expect(r.statusCode, r.body).toBe(200);
  return `preveo_session=${r.cookies.find((c) => c.name === 'preveo_session')!.value}`;
};
const call = async (cookie: string, method: 'GET' | 'POST', url: string, payload?: object) => {
  const r = await app.inject({ method, url, headers: { origin: ORIGIN, cookie }, ...(payload ? { payload } : {}) });
  return { status: r.statusCode, body: r.json() };
};

beforeAll(async () => {
  conn = connect(inject('appUrl'));
  app = await buildApp({ config: { adminCodeRequired: false, dev: true, port: 0, origin: ORIGIN, secureCookie: false, databaseUrl: '', key: Buffer.alloc(32, 7), mediaDir: '', smtpUrl: null, mailFrom: 'x' }, db: conn.db, storage: diskStorage(mkdtempSync(join(tmpdir(), 'preveo-'))), mailer: { enabled: true, async send() { /* rien */ } } });
  const passwordHash = await hashPassword(PASSWORD);
  const user = async (n: string) => (await conn.db.insert(users).values({ email: `${n}@import.exemple.test`, fullName: n, passwordHash }).returning())[0]!.id;
  const adminId = await user('admin'), editorId = await user('editor');
  const org = await createOrganization(conn.db, { name: 'Zeta', adminUserId: adminId });
  await withContext(conn.db, { userId: adminId, organizationId: org.organizationId }, async (tx) => {
    existingSite = (await tx.insert(sites).values({ organizationId: org.organizationId, companyId: org.companyId, name: 'atelier nord', siteType: 'atelier' }).returning())[0]!.id;
    await tx.insert(organizationMembers).values({ organizationId: org.organizationId, userId: editorId, role: 'editor', scope: 'all' });
  });
  [admin, editor] = [await login('admin@import.exemple.test'), await login('editor@import.exemple.test')];
});
afterAll(async () => { await app.close(); await conn.close(); });

test("réservé à l'administrateur ; un fichier avec une ligne refusée n'importe rien", async () => {
  expect((await call(editor, 'POST', '/api/import/preview', { fileName: 'a.md', text: FILE })).status).toBe(403);
  const broken = FILE.replace('| VIS-002 | SITE-001 | 2026-10-06 |', '| VIS-002 | SITE-999 | 2026-10-06 |');
  const p = await call(admin, 'POST', '/api/import/preview', { fileName: 'a.md', text: broken });
  expect(p.body.counts).toMatchObject({ invalid: 1, blocked: true });
  expect((await call(admin, 'POST', '/api/import', { fileName: 'a.md', text: broken })).body.error.code).toBe('import_invalid');
  expect((await call(admin, 'GET', '/api/import')).body).toEqual({ toSort: [], batches: [] });
});

test("aperçu puis import : lignes prêtes créées, doutes dans « À trier », réimport sans doublon", async () => {
  const p = await call(admin, 'POST', '/api/import/preview', { fileName: 'rapports.md', text: FILE });
  expect(p.body.counts).toMatchObject({ ready: 12, toSort: 6, invalid: 0, blocked: false, skipped: 0 });
  // L'aperçu n'écrit rien du fichier.
  expect((await call(admin, 'GET', '/api/sync?since=0')).body.rows.visits ?? []).toEqual([]);

  const r = await call(admin, 'POST', '/api/import', { fileName: 'rapports.md', text: FILE });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const rows = (await call(admin, 'GET', '/api/sync?since=0')).body.rows;
  // Le site existant (même nom, casse différente) est repris, pas dupliqué.
  expect(rows.visits.map((v: { siteId: string; status: string; importedAuthorName: string }) => [v.siteId, v.status, v.importedAuthorName])).toEqual([[existingSite, 'completed', 'Claire D.'], [existingSite, 'completed', 'Claire D.']]);
  expect(rows.findings.map((f: { title: string }) => f.title).sort()).toEqual(['Carter de scie manquant', 'Issue de secours encombrée']);
  const done = rows.actions.find((a: { title: string }) => a.title === "Dégager l'issue de secours");
  expect(done).toMatchObject({ status: 'done', priority: 'high', closureNote: expect.stringContaining('Photo') });
  expect(rows.inspections).toEqual([expect.objectContaining({ origin: 'import', status: 'issued', inspectedOn: '2026-02-03' })]);
  expect(rows.inventoryTypes.find((t: { code: string }) => t.code === 'LADDERS').isEnabled).toBe(true);

  const list = (await call(admin, 'GET', '/api/import')).body;
  expect(list.toSort.map((x: { ref: string }) => x.ref).sort()).toEqual(['ACT-003', 'CON-003', 'CTL-002', 'INV-004', 'TRI-001', 'TRI-002']);
  expect(list.batches).toEqual([expect.objectContaining({ fileName: 'rapports.md', applied: 12 })]);
  expect((await call(admin, 'POST', `/api/import/rows/${list.toSort[0].id}/discard`)).status).toBe(200);
  expect((await call(admin, 'GET', '/api/import')).body.toSort).toHaveLength(5);

  const again = await call(admin, 'POST', '/api/import/preview', { fileName: 'rapports.md', text: FILE });
  expect(again.body.counts.skipped).toBe(12);
  await call(admin, 'POST', '/api/import', { fileName: 'rapports.md', text: FILE });
  const after = (await call(admin, 'GET', '/api/sync?since=0')).body.rows;
  expect(after.visits).toHaveLength(2);
  expect(after.actions).toHaveLength(rows.actions.length);
});
