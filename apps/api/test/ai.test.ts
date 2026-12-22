import { createHash, randomBytes, randomUUID as uuid } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect, withContext } from '../src/db/client.ts';
import { createOrganization } from '../src/db/create-organization.ts';
import { accessGrants, organizationMembers, sites, users } from '../src/db/schema.ts';
import { hashPassword } from '../src/lib/crypto.ts';
import { diskStorage } from '../src/lib/storage.ts';

const ORIGIN = 'http://localhost:8088', PASSWORD = 'phrase-de-test-2027', BACK = 'http://localhost:6274/callback';
let app: FastifyInstance, conn: ReturnType<typeof connect>, admin = '', editor = '', reader = '', limited = '', siteId = '', siteB = '';

const login = async (email: string) => {
  const r = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin: ORIGIN }, remoteAddress: `10.2.0.${email.length}`, payload: { email, password: PASSWORD } });
  expect(r.statusCode, r.body).toBe(200);
  return `preveo_session=${r.cookies.find((c) => c.name === 'preveo_session')!.value}`;
};
const call = async (cookie: string, method: 'GET' | 'POST' | 'PUT', url: string, payload?: object) => {
  const r = await app.inject({ method, url, headers: { origin: ORIGIN, cookie }, ...(payload ? { payload } : {}) });
  return { status: r.statusCode, body: r.body ? r.json() : null };
};
/** Parcours complet d'une IA : inscription, accord de la personne, code, jeton. */
async function connectAi(cookie: string, propose: boolean) {
  const reg = await app.inject({ method: 'POST', url: '/api/oauth/register', payload: { client_name: 'Assistant de test', redirect_uris: [BACK] } });
  expect(reg.statusCode, reg.body).toBe(201);
  const clientId = reg.json().client_id as string;
  const verifier = randomBytes(40).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const q = { client_id: clientId, redirect_uri: BACK, code_challenge: challenge, code_challenge_method: 'S256', state: 'abc' };
  const ok = await call(cookie, 'POST', '/api/oauth/authorize', { ...q, allow: true, propose });
  if (ok.status !== 200) return { error: ok.body.error?.code as string };
  const url = new URL(ok.body.redirect);
  expect(url.searchParams.get('state')).toBe('abc');
  const code = url.searchParams.get('code')!;
  const form = (v: Record<string, string>) => app.inject({ method: 'POST', url: '/api/oauth/token', headers: { 'content-type': 'application/x-www-form-urlencoded' }, payload: new URLSearchParams(v).toString() });
  expect((await form({ grant_type: 'authorization_code', code, code_verifier: 'x'.repeat(43), client_id: clientId, redirect_uri: BACK })).statusCode).toBe(400);
  // Un mauvais vérificateur a brûlé le code : il faut en redemander un.
  const again = new URL((await call(cookie, 'POST', '/api/oauth/authorize', { ...q, allow: true, propose })).body.redirect).searchParams.get('code')!;
  const t = await form({ grant_type: 'authorization_code', code: again, code_verifier: verifier, client_id: clientId, redirect_uri: BACK });
  expect(t.statusCode, t.body).toBe(200);
  expect((await form({ grant_type: 'authorization_code', code: again, code_verifier: verifier })).statusCode).toBe(400);
  return { access: t.json().access_token as string, refresh: t.json().refresh_token as string, form };
}
let rpcId = 1;
const mcp = async (access: string, method: string, params: object = {}) => {
  const r = await app.inject({ method: 'POST', url: '/mcp', headers: { authorization: `Bearer ${access}`, accept: 'application/json, text/event-stream', 'content-type': 'application/json', 'mcp-protocol-version': '2025-06-18' }, payload: { jsonrpc: '2.0', id: rpcId++, method, params } });
  return { status: r.statusCode, body: r.body ? r.json() : null, headers: r.headers };
};
const tool = async (access: string, name: string, args: object = {}) => {
  const r = await mcp(access, 'tools/call', { name, arguments: args });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  return { error: r.body.result?.isError === true, data: r.body.result?.isError ? r.body.result.content[0].text : JSON.parse(r.body.result.content[0].text) };
};

beforeAll(async () => {
  conn = connect(inject('appUrl'));
  app = await buildApp({ config: { adminCodeRequired: false, dev: true, port: 0, origin: ORIGIN, secureCookie: false, databaseUrl: '', key: Buffer.alloc(32, 7), mediaDir: '', smtpUrl: null, mailFrom: 'x' }, db: conn.db, storage: diskStorage(mkdtempSync(join(tmpdir(), 'preveo-'))), mailer: { enabled: true, async send() { /* rien */ } } });
  const passwordHash = await hashPassword(PASSWORD);
  const user = async (n: string, fullName: string) => (await conn.db.insert(users).values({ email: `${n}@ai.exemple.test`, fullName, passwordHash }).returning())[0]!.id;
  const adminId = await user('admin', 'Alice Admin'), editorId = await user('editor', 'Éric Éditeur'), readerId = await user('reader', 'Rita Lecture'), limitedId = await user('limited-b', 'Lina Limitée');
  const org = await createOrganization(conn.db, { name: 'Epsilon', adminUserId: adminId });
  await withContext(conn.db, { userId: adminId, organizationId: org.organizationId }, async (tx) => {
    siteId = (await tx.insert(sites).values({ organizationId: org.organizationId, companyId: org.companyId, name: 'Atelier', siteType: 'atelier' }).returning())[0]!.id;
    siteB = (await tx.insert(sites).values({ organizationId: org.organizationId, companyId: org.companyId, name: 'Entrepôt', siteType: 'entrepot' }).returning())[0]!.id;
    await tx.insert(organizationMembers).values([{ organizationId: org.organizationId, userId: limitedId, role: 'editor', scope: 'assigned' }, { organizationId: org.organizationId, userId: editorId, role: 'editor', scope: 'all' }, { organizationId: org.organizationId, userId: readerId, role: 'reader', scope: 'all' }]);
    await tx.insert(accessGrants).values({ organizationId: org.organizationId, companyId: org.companyId, userId: limitedId, siteId: siteB, permission: 'write' });
  });
  [admin, editor, reader, limited] = [await login('admin@ai.exemple.test'), await login('editor@ai.exemple.test'), await login('reader@ai.exemple.test'), await login('limited-b@ai.exemple.test')];
});
afterAll(async () => { await app.close(); await conn.close(); });

test("découverte OAuth et refus sans jeton, avec l'adresse des métadonnées", async () => {
  const meta = await app.inject({ method: 'GET', url: '/.well-known/oauth-authorization-server' });
  expect(meta.json()).toMatchObject({ code_challenge_methods_supported: ['S256'], token_endpoint: `${ORIGIN}/api/oauth/token` });
  const r = await mcp('faux', 'tools/list');
  expect(r.status).toBe(401);
  expect(r.headers['www-authenticate']).toContain('resource_metadata=');
  const bad = await app.inject({ method: 'POST', url: '/api/oauth/register', payload: { redirect_uris: ['http://pirate.example/cb'] } });
  expect(bad.statusCode).toBe(400);
});

test("désactivée par défaut : aucune IA ne se connecte tant que l'administrateur n'a pas ouvert l'accès", async () => {
  expect(await connectAi(editor, false)).toEqual({ error: 'ai_disabled' });
  expect((await call(editor, 'PUT', '/api/ai', { enabled: true, shareNames: false })).status).toBe(403);
  expect((await call(admin, 'PUT', '/api/ai', { enabled: true, shareNames: false })).status).toBe(200);
});

test("lecture : les mêmes droits qu'à l'écran, noms remplacés, journal tenu", async () => {
  const visitId = uuid();
  const send = (changes: object, entity = 'visits', rowId = visitId) => call(editor, 'POST', '/api/sync', { clientId: uuid(), mutations: [{ id: uuid(), entity, rowId, base: null, op: 'write', changes }] });
  expect((await send({ siteId, visitKind: 'routine', visitedAt: '2026-12-22T09:00:00.000Z', status: 'draft', checklistSnapshot: [{ key: 'p1', label: 'Sorties', codeBooks: ['III'] }], checklistAnswers: { p1: 'nok' }, codeBooks: [] })).body.results[0].status).toBe('ok');

  const ai = await connectAi(editor, true);
  if ('error' in ai) throw new Error(ai.error);
  const tools = (await mcp(ai.access, 'tools/list')).body.result.tools.map((t: { name: string }) => t.name);
  expect(tools).toEqual(expect.arrayContaining(['list_visits', 'get_visit', 'list_actions', 'list_deadlines', 'legal_reference', 'propose_finding', 'propose_action']));
  expect(tools.join()).not.toMatch(/delete|close|sign|send|issue/);
  const visits = (await tool(ai.access, 'list_visits')).data;
  expect(visits).toEqual([expect.objectContaining({ id: visitId, site: 'Atelier', author: 'Personne 1' })]);
  expect(JSON.stringify(visits)).not.toContain('Éric');
  expect((await tool(ai.access, 'get_visit', { visitId })).data.checklist).toEqual([{ point: 'Sorties', answer: 'nok', codeBooks: ['III'] }]);
  expect((await tool(ai.access, 'list_deadlines')).data.deadlines.length).toBeGreaterThan(0);

  // Un brouillon d'un autre n'est pas visible pour un lecteur : l'IA du lecteur ne le voit pas non plus.
  const readerAi = await connectAi(reader, true);
  if ('error' in readerAi) throw new Error(readerAi.error);
  expect((await tool(readerAi.access, 'list_visits')).data).toEqual([]);
  expect((await mcp(readerAi.access, 'tools/list')).body.result.tools.map((t: { name: string }) => t.name)).not.toContain('propose_action');

  const logged = await call(admin, 'GET', '/api/ai');
  expect(logged.body.connections.length).toBe(2);
  expect(logged.body).toMatchObject({ enabled: true, shareNames: false, url: `${ORIGIN}/mcp` });

  // Proposer puis valider : la ligne naît par le même chemin qu'une saisie, signée par la personne.
  const p = await tool(ai.access, 'propose_finding', { visitId, title: 'Sortie encombrée', severity: 'high', codeBooks: ['III'], source: 'Rapport 2025, p. 3' });
  expect(p.data.status).toMatch(/valider/);
  const list = await call(editor, 'GET', '/api/proposals');
  expect(list.body).toEqual([expect.objectContaining({ kind: 'finding', source: 'Rapport 2025, p. 3' })]);
  expect((await call(reader, 'GET', '/api/proposals')).status).toBe(403);
  expect((await call(editor, 'POST', `/api/proposals/${list.body[0].id}`, { accept: true })).status).toBe(200);
  const pulled = (await call(editor, 'GET', '/api/sync?since=0')).body.rows.findings;
  expect(pulled).toEqual([expect.objectContaining({ title: 'Sortie encombrée', severity: 'high' })]);
  expect(pulled[0].description).toContain('Proposé par une IA, validé par Éric Éditeur');
  expect((await call(editor, 'GET', '/api/proposals')).body).toEqual([]);

  // Renouvellement : l'ancien jeton de renouvellement ne sert qu'une fois.
  const fresh = await ai.form({ grant_type: 'refresh_token', refresh_token: ai.refresh });
  expect(fresh.statusCode).toBe(200);
  expect((await ai.form({ grant_type: 'refresh_token', refresh_token: ai.refresh })).statusCode).toBe(400);
  expect((await mcp(fresh.json().access_token, 'tools/list')).status).toBe(200);

  // Couper l'accès coupe tout de suite les connexions.
  await call(admin, 'PUT', '/api/ai', { enabled: false, shareNames: false });
  expect((await mcp(fresh.json().access_token, 'tools/list')).status).toBe(401);
});

test("personne limitée à un site : ni les propositions ni les noms des autres sites", async () => {
  await call(admin, 'PUT', '/api/ai', { enabled: true, shareNames: false });
  const ai = await connectAi(editor, true), own = await connectAi(limited, true);
  if ('error' in ai || 'error' in own) throw new Error('connexion');
  const a = (await tool(ai.access, 'propose_action', { title: 'Pour Atelier', siteId })).data.proposalId;
  const b = (await tool(ai.access, 'propose_action', { title: 'Pour Entrepôt', siteId: siteB })).data.proposalId;
  expect((await call(limited, 'GET', '/api/proposals')).body.map((p: { id: string }) => p.id)).toEqual([b]);
  expect((await call(limited, 'POST', `/api/proposals/${a}`, { accept: false })).status).toBe(404);
  expect((await call(limited, 'POST', `/api/proposals/${b}`, { accept: true })).status).toBe(200);
  expect((await tool(own.access, 'company_profile')).data.sites).toEqual([{ id: siteB, name: 'Entrepôt' }]);
});

test("l'accord montre l'adresse de retour, et changer de mot de passe coupe les IA connectées", async () => {
  const reg = await app.inject({ method: 'POST', url: '/api/oauth/register', payload: { client_name: 'Nom trompeur', redirect_uris: ['https://ailleurs.example/cb'] } });
  const q = new URLSearchParams({ client_id: reg.json().client_id, redirect_uri: 'https://ailleurs.example/cb', code_challenge: 'a'.repeat(43), code_challenge_method: 'S256' });
  expect((await call(editor, 'GET', `/api/oauth/request?${q}`)).body).toMatchObject({ clientName: 'Nom trompeur', returnsTo: 'ailleurs.example' });
  const ai = await connectAi(editor, false);
  if ('error' in ai) throw new Error(ai.error);
  expect((await mcp(ai.access, 'tools/list')).status).toBe(200);
  expect((await call(editor, 'POST', '/api/me/password', { current: PASSWORD, next: 'autre-phrase-de-test-2027' })).status).toBe(200);
  expect((await mcp(ai.access, 'tools/list')).status).toBe(401);
  expect((await ai.form({ grant_type: 'refresh_token', refresh_token: ai.refresh })).statusCode).toBe(400);
});
