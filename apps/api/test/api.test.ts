import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Member, Role, Site, Teams } from '@preveo/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { Secret, TOTP } from 'otpauth';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, inject, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import type { Config } from '../src/config.ts';
import { assertRestrictedRole, connect, withContext } from '../src/db/client.ts';
import { createOrganization } from '../src/db/create-organization.ts';
import { auditLogs, authTokens, companies, sessions, users } from '../src/db/schema.ts';
import { hashPassword } from '../src/lib/crypto.ts';
import type { Mail } from '../src/lib/mailer.ts';
import { diskStorage } from '../src/lib/storage.ts';

const ORIGIN = 'http://localhost:8088';
const PASSWORD = 'phrase-de-test-2027';
const config: Config = { adminCodeRequired: true, dev: true, port: 0, origin: ORIGIN, secureCookie: false, databaseUrl: '', key: Buffer.alloc(32, 7), mediaDir: '', smtpUrl: null, mailFrom: 'x' };
const mails: Mail[] = [];
let app: FastifyInstance;
let conn: ReturnType<typeof connect>;
let admin: Client, orgA: Awaited<ReturnType<typeof createOrganization>>, orgB: typeof orgA, adminB: Client;

beforeAll(async () => {
  conn = connect(inject('appUrl'));
  app = await buildApp({
    config, db: conn.db, storage: diskStorage(mkdtempSync(join(tmpdir(), 'preveo-'))),
    mailer: { enabled: true, async send(m) { mails.push(m); } },
  });
  const make = async (email: string, name: string) => {
    const [u] = await conn.db.insert(users).values({ email, fullName: name, passwordHash: await hashPassword(PASSWORD) }).returning();
    return u!.id;
  };
  orgA = await createOrganization(conn.db, { name: 'Alpha', adminUserId: await make('admin-a@exemple.test', 'Admin A') });
  orgB = await createOrganization(conn.db, { name: 'Beta', adminUserId: await make('admin-b@exemple.test', 'Admin B') });
  admin = await new Client('admin-a@exemple.test').loginWithCode();
  adminB = await new Client('admin-b@exemple.test').loginWithCode();
});
afterAll(async () => { await app.close(); await conn.close(); });

let nextIp = 1;
class Client {
  cookie = ''; secret = ''; recovery: string[] = []; email: string; ip = `10.0.0.${nextIp++}`;
  constructor(email: string) { this.email = email; }
  async call(method: string, url: string, body?: unknown, headers: Record<string, string> = {}) {
    const r = await app.inject({ method: method as 'GET', url, headers: { origin: ORIGIN, cookie: this.cookie, ...headers }, remoteAddress: this.ip, ...(body === undefined ? {} : { payload: body as object }) });
    const c = r.cookies.find((x) => x.name === 'preveo_session');
    if (c) this.cookie = c.value ? `preveo_session=${c.value}` : '';
    return { status: r.statusCode, body: r.headers['content-type']?.includes('json') ? r.json() : r.rawPayload, code: r.headers['content-type']?.includes('json') ? r.json().error?.code : undefined, headers: r.headers };
  }
  get = (url: string, h?: Record<string, string>) => this.call('GET', url, undefined, h);
  login = (extra: object = {}) => this.call('POST', '/api/auth/login', { email: this.email, password: PASSWORD, ...extra });
  code(offset = 0) { return new TOTP({ secret: Secret.fromBase32(this.secret) }).generate({ timestamp: Date.now() + offset * 30_000 }); }
  /** Rend possible un nouveau code sans attendre 30 secondes. */
  async freshCode() { await conn.db.update(users).set({ totpLastStep: null }).where(eq(users.email, this.email)); return this.code(); }
  async loginWithCode() {
    await this.login();
    this.secret = (await this.call('POST', '/api/me/totp/start')).body.secret;
    this.recovery = (await this.call('POST', '/api/me/totp/enable', { code: this.code() })).body.recoveryCodes;
    return this;
  }
}
const linkToken = (m: Mail | undefined) => m?.text.match(/\/lien#(\S+)/)?.[1] ?? '';
async function invite(email: string, role: Role, extra: object = {}) {
  const r = await admin.call('POST', '/api/members', { email, fullName: email.split('@')[0], role, scope: 'all', ...extra });
  expect(r.status, JSON.stringify(r.body)).toBe(200);
  const c = new Client(email);
  expect((await c.call('POST', '/api/auth/accept', { token: linkToken(mails.at(-1)), password: PASSWORD, fullName: `Nom ${role}` })).status).toBe(200);
  await c.login();
  return { client: c, id: r.body.userId as string };
}
const site = (name: string) => ({ name, siteType: 'atelier', postalCode: '1000' });

test("l'API refuse un compte qui contourne l'isolation", async () => {
  const root = connect(inject('adminUrl'), 1);
  await expect(assertRestrictedRole(root.db)).rejects.toThrow(/RLS/);
  await root.close();
  await expect(assertRestrictedRole(conn.db)).resolves.toBeUndefined();
});

describe('connexion', () => {
  test('sans session : rien', async () => {
    for (const url of ['/api/me', '/api/company', '/api/sites', '/api/members', '/api/teams', '/api/me/devices'])
      expect((await new Client('x').get(url)).status, url).toBe(401);
  });

  test('adresse inconnue et mauvais mot de passe : même réponse', async () => {
    const unknown = await new Client('personne@exemple.test').login();
    const wrong = await new Client('admin-b@exemple.test').login({ password: 'faux' });
    expect(unknown.status).toBe(401);
    expect(wrong.body).toEqual(unknown.body);
    expect((await new Client('pas une adresse').login()).body).toEqual(unknown.body);
  });

  test('code demandé après le mot de passe, puis refusé au second usage', async () => {
    const c = new Client(admin.email); c.secret = admin.secret;
    expect((await c.login()).code).toBe('code_required');
    expect((await c.login({ code: '000000' })).code).toBe('invalid_code');
    const code = await c.freshCode();
    const cookie = await c.login({ code });
    expect(cookie.status).toBe(200);
    expect(String(cookie.headers['set-cookie'])).toMatch(/HttpOnly.*SameSite=Lax/i);
    expect((await new Client(admin.email).login({ code })).code).toBe('invalid_code');
  });

  test('code de secours : une seule fois', async () => {
    const code = adminB.recovery[0];
    expect((await new Client(adminB.email).login({ code })).status).toBe(200);
    expect((await new Client(adminB.email).login({ code })).code).toBe('invalid_code');
  });

  test('un seul de deux essais simultanés passe avec le même code', async () => {
    const c = new Client(adminB.email); c.secret = adminB.secret;
    const code = await c.freshCode();
    const r = await Promise.all([new Client(c.email).login({ code }), new Client(c.email).login({ code })]);
    expect(r.map((x) => x.status).sort()).toEqual([200, 401]);
  });

  test('blocage après 5 échecs, même avec le bon mot de passe, et titulaire prévenu', async () => {
    const { client } = await invite('bloque@exemple.test', 'reader');
    for (let i = 0; i < 5; i++) expect((await client.login({ password: 'faux' })).status).toBe(401);
    expect((await client.login()).code).toBe('too_many_attempts');
    expect(mails.some((m) => m.to === client.email && /Tentatives/.test(m.subject))).toBe(true);
  });

  test("écriture depuis un autre site ou sans origine : refusée", async () => {
    expect((await admin.call('PATCH', '/api/company', { name: 'Pirate' }, { origin: 'https://pirate.test' })).code).toBe('bad_origin');
    const r = await app.inject({ method: 'PATCH', url: '/api/company', headers: { cookie: admin.cookie }, payload: { name: 'Pirate' } });
    expect(r.statusCode).toBe(403);
  });

  test('session révoquée ou expirée : refusée aussitôt', async () => {
    const { client } = await invite('appareils@exemple.test', 'reader');
    const second = new Client(client.email); await second.login({ sharedDevice: true });
    const devices = (await client.get('/api/me/devices')).body as { id: string; current: boolean; shared: boolean }[];
    expect(devices).toHaveLength(2);
    const other = devices.find((d) => !d.current)!;
    expect(other.shared).toBe(true);
    expect((await admin.call('DELETE', `/api/me/devices/${other.id}`)).status).toBe(404);
    expect((await client.call('DELETE', `/api/me/devices/${other.id}`)).status).toBe(200);
    expect((await second.get('/api/me')).status).toBe(401);
    await conn.db.update(sessions).set({ expiresAt: new Date(0) }).where(eq(sessions.id, devices.find((d) => d.current)!.id));
    expect((await client.get('/api/me')).status).toBe(401);
  });

  test('déconnexion : le cookie volé ne sert plus', async () => {
    const { client } = await invite('sortie@exemple.test', 'reader');
    const stolen = client.cookie;
    await client.call('POST', '/api/auth/logout');
    expect((await client.get('/api/me', { cookie: stolen })).status).toBe(401);
  });

  test("administrateur sans code : seul l'écran d'activation est ouvert", async () => {
    const { client } = await invite('admin2@exemple.test', 'admin');
    expect((await client.get('/api/me')).body.mfaSetupRequired).toBe(true);
    for (const url of ['/api/company', '/api/members', '/api/sites', '/api/teams']) expect((await client.get(url)).code, url).toBe('mfa_setup_required');
    await client.loginWithCode();
    expect((await client.get('/api/members')).status).toBe(200);
    expect((await client.call('POST', '/api/me/totp/disable', { code: await client.freshCode() })).code).toBe('totp_mandatory');
  });
});

describe('liens', () => {
  test('mot de passe oublié : même réponse, usage unique, sessions fermées', async () => {
    const { client } = await invite('oubli@exemple.test', 'reader');
    const before = mails.length;
    const known = await client.call('POST', '/api/auth/forgot', { email: client.email });
    expect((await client.call('POST', '/api/auth/forgot', { email: 'personne@exemple.test' })).body).toEqual(known.body);
    await expect.poll(() => mails.length).toBe(before + 1);
    const token = linkToken(mails.at(-1));
    expect((await client.call('POST', '/api/auth/token', { token })).body.purpose).toBe('password_reset');
    expect((await client.call('POST', '/api/auth/accept', { token, password: 'court' })).code).toBe('invalid_input');
    expect((await client.call('POST', '/api/auth/accept', { token, password: 'nouvelle-phrase-2027' })).status).toBe(200);
    expect((await client.call('POST', '/api/auth/accept', { token, password: 'encore-une-phrase' })).code).toBe('invalid_link');
    expect((await client.get('/api/me')).status).toBe(401);
    expect((await client.login()).status).toBe(401);
    expect((await client.login({ password: 'nouvelle-phrase-2027' })).status).toBe(200);
  });

  test('invitation expirée ou remplacée : refusée', async () => {
    const r = await admin.call('POST', '/api/members', { email: 'tard@exemple.test', fullName: 'Tard', role: 'reader', scope: 'all' });
    expect(r.body.link).toBeNull(); // jamais renvoyé à l'écran quand un e-mail part
    const old = linkToken(mails.at(-1));
    await admin.call('POST', `/api/members/${r.body.userId}/invite`);
    const token = linkToken(mails.at(-1));
    const c = new Client('tard@exemple.test');
    expect((await c.call('POST', '/api/auth/accept', { token: old, password: PASSWORD })).code).toBe('invalid_link');
    await conn.db.update(authTokens).set({ expiresAt: new Date(0) }).where(eq(authTokens.userId, r.body.userId));
    expect((await c.call('POST', '/api/auth/accept', { token, password: PASSWORD })).code).toBe('invalid_link');
    expect((await c.login({ password: '!' })).status).toBe(401);
  });
});

describe('droits', () => {
  const clients = {} as Record<Role, Client>;
  let siteId = '';
  beforeAll(async () => {
    clients.admin = admin;
    for (const role of ['editor', 'contributor', 'reader'] as const) clients[role] = (await invite(`${role}@exemple.test`, role)).client;
    siteId = (await admin.call('POST', '/api/sites', site('Droits'))).body.id;
  });
  const matrix: [string, string, () => unknown, Role[]][] = [
    ['GET', '/api/company', () => undefined, ['admin', 'editor', 'contributor', 'reader']],
    ['GET', '/api/sites', () => undefined, ['admin', 'editor', 'contributor', 'reader']],
    ['GET', '/api/teams', () => undefined, ['admin', 'editor', 'contributor', 'reader']],
    ['PATCH', '/api/company', () => ({ city: 'Namur' }), ['admin']],
    ['DELETE', '/api/company/logo', () => undefined, ['admin']],
    ['POST', '/api/sites', () => site('Nouveau'), ['admin', 'editor']],
    ['PUT', '/api/sites/:site', () => site('Droits'), ['admin', 'editor']],
    ['GET', '/api/members', () => undefined, ['admin']],
    ['POST', '/api/members', () => ({ email: 'editor@exemple.test', fullName: 'x', role: 'admin', scope: 'all' }), ['admin']],
    ['PUT', '/api/members/:org/access', () => ({ role: 'admin', scope: 'all' }), ['admin']],
    ['DELETE', '/api/members/:org', () => undefined, ['admin']],
    ['POST', '/api/members/:org/reset-code', () => undefined, ['admin']],
    ['PUT', '/api/members/:org/unit', () => ({ unitId: null }), ['admin']],
    ['POST', '/api/teams', () => ({ name: 'x', kind: 'team', parentId: orgA.sippId }), ['admin']],
    ['PATCH', '/api/teams/:sipp', () => ({ name: 'SIPP' }), ['admin']],
    ['DELETE', '/api/teams/:org', () => undefined, ['admin']],
    ['POST', '/api/exports', () => ({ list: 'members', format: 'csv' }), ['admin']],
    ['POST', '/api/exports', () => ({ list: 'sites', format: 'csv' }), ['admin', 'editor', 'contributor', 'reader']],
  ];
  test.each(matrix)('%s %s', async (method, url, body, allowed) => {
    const path = url.replace(':site', siteId).replace(':sipp', orgA.sippId).replace(':org', orgA.organizationId);
    for (const role of ['admin', 'editor', 'contributor', 'reader'] as const) {
      const r = await clients[role].call(method, path, body());
      if (allowed.includes(role)) expect(r.code, role).not.toBe('forbidden');
      else expect(r.code, role).toBe('forbidden');
    }
  });

  test('membre limité à des sites : les autres sont invisibles', async () => {
    const [read, write, hidden] = await Promise.all(['Lecture', 'Écriture', 'Caché'].map(async (n) => (await admin.call('POST', '/api/sites', site(n))).body.id as string));
    const grants = [{ siteId: read, permission: 'read' }, { siteId: write, permission: 'write' }];
    const { client, id } = await invite('limite@exemple.test', 'editor', { scope: 'assigned', grants });
    const names = async () => ((await client.get('/api/sites')).body as Site[]).map((s) => `${s.name}:${s.canWrite}`);
    expect(await names()).toEqual(['Écriture:true', 'Lecture:false']);
    expect((await client.call('PUT', `/api/sites/${write}`, site('Écriture'))).status).toBe(200);
    expect((await client.call('PUT', `/api/sites/${read}`, site('x'))).status).toBe(403);
    expect((await client.call('PUT', `/api/sites/${hidden}`, site('x'))).status).toBe(404);
    expect((await client.call('POST', '/api/sites', site('x'))).status).toBe(403);
    await admin.call('PUT', `/api/members/${id}/access`, { role: 'reader', scope: 'assigned', grants: [{ siteId: write, permission: 'write' }] });
    expect(await names()).toEqual(['Écriture:false']);
    await admin.call('PUT', `/api/members/${id}/access`, { role: 'reader', scope: 'assigned', grants: [] });
    expect(await names()).toEqual([]);
  });

  test('changer des droits exige un code récent', async () => {
    const old = new Date(Date.now() - 20 * 60_000);
    await conn.db.update(sessions).set({ mfaAt: old }).where(eq(sessions.userId, (await admin.get('/api/me')).body.user.id));
    const body = { email: 'tardif@exemple.test', fullName: 'x', role: 'reader', scope: 'all' };
    expect((await admin.call('POST', '/api/members', body)).code).toBe('confirm_code_required');
    expect((await admin.call('POST', '/api/me/confirm', { code: await admin.freshCode() })).status).toBe(200);
    expect((await admin.call('POST', '/api/members', body)).status).toBe(200);
  });

  test("départ : accès coupé à la requête suivante, équipe sans responsable", async () => {
    const { client, id } = await invite('depart@exemple.test', 'editor');
    const unit = (await admin.call('POST', '/api/teams', { name: 'Provisoire', kind: 'team', parentId: orgA.rootId, managerUserId: id })).body.id;
    expect((await admin.call('DELETE', `/api/members/${id}`)).status).toBe(200);
    expect((await client.get('/api/sites')).status).toBe(401);
    expect((await client.login()).status).toBe(200);
    expect((await client.get('/api/me')).code).toBe('no_organization');
    expect(((await admin.get('/api/teams')).body as Teams).units.find((u) => u.id === unit)!.managerUserId).toBeNull();
    await admin.call('DELETE', `/api/teams/${unit}`);
  });

  test('il reste toujours un administrateur, même avec deux retraits simultanés', async () => {
    const me = (await adminB.get('/api/me')).body.user.id;
    expect((await adminB.call('DELETE', `/api/members/${me}`)).code).toBe('last_admin');
    expect((await adminB.call('PUT', `/api/members/${me}/access`, { role: 'reader', scope: 'all' })).code).toBe('last_admin');
    const r = await adminB.call('POST', '/api/members', { email: 'second-b@exemple.test', fullName: 'Second', role: 'admin', scope: 'all' });
    // Une invitation en attente ne compte pas comme administrateur.
    expect((await adminB.call('DELETE', `/api/members/${me}`)).code).toBe('last_admin');
    const second = new Client('second-b@exemple.test');
    await second.call('POST', '/api/auth/accept', { token: linkToken(mails.at(-1)), password: PASSWORD });
    await second.loginWithCode();
    const both = await Promise.all([adminB.call('DELETE', `/api/members/${r.body.userId}`), second.call('DELETE', `/api/members/${me}`)]);
    expect(both.filter((x) => x.status === 200)).toHaveLength(1);
    const admins = await withContext(conn.db, { organizationId: orgB.organizationId }, (tx) =>
      tx.execute(sql`select 1 from organization_members where role = 'admin' and revoked_at is null and organization_id = ${orgB.organizationId}`));
    expect(admins).toHaveLength(1);
    if (both[0]!.status !== 200) adminB = second;
  });
});

describe('isolation entre entreprises', () => {
  test("aucune ressource de l'autre entreprise", async () => {
    const siteA = (await admin.call('POST', '/api/sites', site('Secret A'))).body.id;
    const members = (await admin.get('/api/members')).body as Member[];
    expect(((await adminB.get('/api/sites')).body as Site[]).map((x) => x.name)).not.toContain('Secret A');
    expect((await adminB.call('PUT', `/api/sites/${siteA}`, site('x'))).status).toBe(404);
    expect((await adminB.call('PATCH', `/api/teams/${orgA.sippId}`, { name: 'x' })).status).toBe(404);
    expect((await adminB.call('POST', '/api/teams', { name: 'x', kind: 'team', parentId: orgA.rootId })).code).toBe('invalid_unit');
    expect((await adminB.get('/api/company', { 'x-organization-id': orgA.organizationId })).status).toBe(404);
    const target = members.find((m) => m.email === 'reader@exemple.test')!.userId;
    for (const [m, u] of [['DELETE', ''], ['PUT', '/access'], ['POST', '/reset-code'], ['PUT', '/unit']] as const)
      expect((await adminB.call(m, `/api/members/${target}${u}`, m === 'PUT' ? (u === '/access' ? { role: 'reader', scope: 'all' } : { unitId: null }) : undefined)).status, u).toBeGreaterThanOrEqual(403);
    expect((await adminB.call('POST', '/api/members', { email: 'grant-b@exemple.test', fullName: 'x', role: 'reader', scope: 'assigned', grants: [{ siteId: siteA, permission: 'read' }] })).code).toBe('invalid_sites');
  });

  test('personne membre des deux : chaque entreprise séparée, code protégé', async () => {
    const r = await adminB.call('POST', '/api/members', { email: 'editor@exemple.test', fullName: 'Autre nom', role: 'reader', scope: 'all' });
    expect(linkToken(mails.at(-1))).toBe('');
    const c = new Client('editor@exemple.test'); await c.login();
    const me = (await c.get('/api/me')).body;
    expect(me.organizations).toHaveLength(2);
    expect(me.user.fullName).toBe('Nom editor');
    expect((await c.call('POST', '/api/sites', site('x'), { 'x-organization-id': orgB.organizationId })).status).toBe(403);
    expect((await adminB.call('POST', `/api/members/${r.body.userId}/reset-code`)).status).toBe(403);
  });
});

describe('entreprise', () => {
  test('coordonnées, BCE et couleur contrôlés', async () => {
    expect((await admin.call('PATCH', '/api/company', { bceNumber: '0123.456.700' })).code).toBe('invalid_bce');
    expect((await admin.call('PATCH', '/api/company', { brandColor: '#ffe08a' })).code).toBe('invalid_input');
    expect((await admin.call('PATCH', '/api/company', { secondColor: '#ffffff' })).code).toBe('invalid_input');
    expect((await admin.call('PATCH', '/api/company', { secondColor: '#FACC15' })).status).toBe(200);
    expect((await admin.get('/api/company')).body.consultationBody).toBeNull();
    expect((await admin.call('PATCH', '/api/company', { bceNumber: '0000000000', brandColor: '#1C6B45', website: 'https://exemple.test', phone: '', consultationBody: 'cppt' })).status).toBe(200);
    expect((await admin.get('/api/company')).body).toMatchObject({ bceNumber: '0000.000.000', brandColor: '#1c6b45', secondColor: '#facc15', phone: null, consultationBody: 'cppt' });
  });

  test('état des sauvegardes : réservé aux administrateurs', async () => {
    const state = async () => (await admin.get('/api/backup')).body.state;
    expect(await state()).toBe('none');
    config.backupStatus = join(mkdtempSync(join(tmpdir(), 'preveo-')), 'backup.json');
    const now = Math.floor(Date.now() / 1000);
    for (const [ok, at, expected] of [[true, now, 'ok'], [true, now - 2 * 86400, 'late'], [false, now, 'failed'], [false, null, 'failed']] as const) {
      writeFileSync(config.backupStatus, JSON.stringify({ ok, at }));
      expect(await state()).toBe(expected);
    }
    expect((await new Client('personne@exemple.test').get('/api/backup')).status).toBe(401);
  });

  test('logo : réécrit en PNG, faux fichier refusé, invisible ailleurs', async () => {
    const jpeg = await sharp({ create: { width: 1200, height: 300, channels: 3, background: '#0a5db8' } }).jpeg().toBuffer();
    const put = (data: Buffer, type = 'image/jpeg') => app.inject({ method: 'PUT', url: '/api/company/logo', headers: { origin: ORIGIN, cookie: admin.cookie, 'content-type': type }, payload: data });
    const id = (await put(jpeg)).json().logoMediaId;
    const got = await admin.get(`/api/company/logo/${id}`);
    expect(got.headers['content-type']).toBe('image/png');
    expect(await sharp(got.body as Buffer).metadata()).toMatchObject({ format: 'png', width: 800, height: 200 });
    expect((await adminB.get(`/api/company/logo/${id}`)).status).toBe(404);
    expect((await put(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'), 'image/png')).json().error.code).toBe('invalid_image');
    expect((await put(Buffer.alloc(3 * 1024 * 1024))).statusCode).toBe(413);
  });

  test('chaque écriture est journalisée', async () => {
    const n = await withContext(conn.db, { organizationId: orgA.organizationId }, (tx) => tx.select().from(auditLogs).where(and(eq(auditLogs.entityType, 'company'), eq(auditLogs.action, 'update'))));
    expect(n.length).toBeGreaterThan(0);
    const [c] = await withContext(conn.db, { organizationId: orgA.organizationId }, (tx) => tx.select().from(companies));
    expect(c!.name).toBe('Alpha');
  });
});

describe('hiérarchie', () => {
  test('déplacer, refuser une boucle, supprimer sans rien perdre', async () => {
    const add = async (name: string, parentId: string, kind = 'team') => (await admin.call('POST', '/api/teams', { name, kind, parentId })).body.id as string;
    const teams = async () => (await admin.get('/api/teams')).body as Teams;
    const prod = await add('Production', orgA.rootId, 'department');
    const cut = await add('Découpe', prod);
    const sub = await add('Sous-équipe', cut);
    expect((await admin.call('PATCH', `/api/teams/${prod}`, { parentId: sub })).code).toBe('unit_cycle');
    expect((await admin.call('POST', '/api/teams', { name: 'SIPP 2', kind: 'sipp', parentId: orgA.rootId })).code).toBe('second_sipp');
    expect((await admin.call('PATCH', `/api/teams/${orgA.rootId}`, { parentId: prod })).code).toBe('root_unit');
    expect((await admin.call('DELETE', `/api/teams/${orgA.rootId}`)).code).toBe('root_unit');
    const { id } = await invite('equipe@exemple.test', 'contributor');
    expect((await admin.call('PUT', `/api/members/${id}/unit`, { unitId: cut, jobTitle: 'Opérateur' })).status).toBe(200);
    expect((await admin.call('PUT', `/api/members/${id}/unit`, { unitId: cut, jobTitle: 'Chef' })).status).toBe(200);
    expect((await admin.call('DELETE', `/api/teams/${cut}`)).status).toBe(200);
    const t = await teams();
    expect(t.units.find((u) => u.id === sub)!.parentId).toBe(prod);
    expect(t.people.find((p) => p.userId === id)).toMatchObject({ unitId: prod, jobTitle: 'Chef' });
    expect(t.people.filter((p) => p.userId === id)).toHaveLength(1);
  });
});

test('code facultatif pour les administrateurs, si le réglage le permet', async () => {
  const { client } = await invite('essai@exemple.test', 'admin');
  const target = { email: 'essai-2@exemple.test', fullName: 'Essai', role: 'reader', scope: 'all' };
  expect((await client.get('/api/me')).body).toMatchObject({ codeMandatory: true, mfaSetupRequired: true });
  expect((await client.call('POST', '/api/members', target)).code).toBe('mfa_setup_required');
  config.adminCodeRequired = false;
  try {
    expect((await client.get('/api/me')).body).toMatchObject({ codeMandatory: false, mfaSetupRequired: false });
    expect((await client.call('POST', '/api/members', target)).status).toBe(200);
    // Un code activé reste demandé, mais peut être retiré.
    await client.loginWithCode();
    expect((await client.login()).code).toBe('code_required');
    expect((await client.call('POST', '/api/me/totp/disable', { code: await client.freshCode() })).status).toBe(200);
    expect((await client.login()).status).toBe(200);
  } finally { config.adminCodeRequired = true; }
});

test("sans e-mail, le lien d'une personne déjà invitée ailleurs n'est jamais montré", async () => {
  const quiet = await buildApp({ config: { ...config, adminCodeRequired: false }, db: conn.db, storage: diskStorage(mkdtempSync(join(tmpdir(), 'preveo-'))), mailer: { enabled: false, async send() { /* rien */ } } });
  const headers = (c: Client) => ({ origin: ORIGIN, cookie: c.cookie });
  const invitee = { email: 'attente@exemple.test', fullName: 'En attente', role: 'reader', scope: 'all' };
  for (const [c, shown] of [[admin, true], [adminB, false]] as const) {
    await c.call('POST', '/api/me/confirm', { code: await c.freshCode() });
    const r = await quiet.inject({ method: 'POST', url: '/api/members', headers: headers(c), payload: invitee });
    expect(r.statusCode, r.body).toBe(200);
    expect(Boolean(r.json().link)).toBe(shown);
  }
  await quiet.close();
});
