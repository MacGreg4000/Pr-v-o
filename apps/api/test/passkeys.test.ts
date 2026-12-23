import { createHash, generateKeyPairSync, type KeyObject, randomBytes, sign } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isoCBOR } from '@simplewebauthn/server/helpers';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { Secret, TOTP } from 'otpauth';
import { afterAll, beforeAll, expect, inject, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect, withContext } from '../src/db/client.ts';
import { createOrganization } from '../src/db/create-organization.ts';
import { organizationMembers, passkeyChallenges, passkeys, sessions, users } from '../src/db/schema.ts';
import { hashPassword, sha256 } from '../src/lib/crypto.ts';
import type { Mail } from '../src/lib/mailer.ts';
import { diskStorage } from '../src/lib/storage.ts';

const ORIGIN = 'http://localhost:8088', PASSWORD = 'phrase-de-test-2027';
let conn: ReturnType<typeof connect>, app: FastifyInstance, ip = 1;
const mails: Mail[] = [], id: Record<string, string> = {}, mail = (n: string) => `${n}@cles.exemple.test`;
const digest = (v: string | Buffer) => createHash('sha256').update(v).digest();
const b64 = (v: Buffer | Uint8Array | string) => Buffer.from(v).toString('base64url');

/** Navigateur sans session, puis connecté. */
function browser() {
  let cookie = ''; const remoteAddress = `10.9.0.${ip++}`;
  const call = async (method: 'GET' | 'POST' | 'DELETE', url: string, payload?: object) => {
    const r = await app.inject({ method, url, headers: { origin: ORIGIN, cookie }, remoteAddress, ...(payload ? { payload } : {}) });
    const c = r.cookies.find((x) => x.name === 'preveo_session'); if (c) cookie = c.value ? `preveo_session=${c.value}` : '';
    return { status: r.statusCode, body: r.json(), code: r.json().error?.code as string | undefined };
  };
  const login = (n: string, extra: object = {}) => call('POST', '/api/auth/login', { email: mail(n), password: PASSWORD, ...extra });
  return { call, login, token: () => cookie.split('=')[1]! };
}
type Browser = ReturnType<typeof browser>;

/** Lecteur d'empreinte simulé : mêmes octets qu'un vrai appareil, avec de quoi tricher. */
class Reader {
  id = b64(randomBytes(16)); counter = 0; handle = ''; pub: KeyObject; key: KeyObject;
  constructor() { const k = generateKeyPairSync('ec', { namedCurve: 'P-256' }); this.pub = k.publicKey; this.key = k.privateKey; }
  private data(flags: number, host: string, extra = Buffer.alloc(0)) { const n = Buffer.alloc(4); n.writeUInt32BE(this.counter); return Buffer.concat([digest(host), Buffer.from([flags]), n, extra]); }
  create(o: { challenge: string; user: { id: string } }, { origin = ORIGIN, host = 'localhost', verified = true } = {}) {
    this.handle = o.user.id;
    const jwk = this.pub.export({ format: 'jwk' }), raw = Buffer.from(this.id, 'base64url'), size = Buffer.alloc(2); size.writeUInt16BE(raw.length);
    const cose = isoCBOR.encode(new Map<number, number | Uint8Array>([[1, 2], [3, -7], [-1, 1], [-2, new Uint8Array(Buffer.from(jwk.x!, 'base64url'))], [-3, new Uint8Array(Buffer.from(jwk.y!, 'base64url'))]]));
    const authData = this.data(verified ? 0x45 : 0x41, host, Buffer.concat([Buffer.alloc(16), size, raw, Buffer.from(cose)]));
    const attestationObject = isoCBOR.encode(new Map<string, never>([['fmt', 'none'], ['attStmt', new Map()], ['authData', new Uint8Array(authData)]] as never));
    return { response: { id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64(JSON.stringify({ type: 'webauthn.create', challenge: o.challenge, origin })), attestationObject: b64(attestationObject), transports: ['internal'] } } };
  }
  get(o: { challenge: string }, { origin = ORIGIN, host = 'localhost', verified = true, key = this.key, handle = this.handle } = {}) {
    const client = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: o.challenge, origin })), data = this.data(verified ? 5 : 1, host);
    return { response: { id: this.id, rawId: this.id, type: 'public-key', clientExtensionResults: {}, response: { clientDataJSON: b64(client), authenticatorData: b64(data), signature: b64(sign('sha256', Buffer.concat([data, digest(client)]), key)), userHandle: handle } } };
  }
}
const register = async (b: Browser, reader = new Reader()) => {
  const start = await b.call('POST', '/api/me/passkeys/start', { password: PASSWORD }); expect(start.status).toBe(200);
  expect((await b.call('POST', '/api/me/passkeys', reader.create(start.body))).status).toBe(200);
  return reader;
};
const ask = async (b: Browser) => (await b.call('POST', '/api/auth/passkey/start', {})).body as { challenge: string };
const enter = async (reader: Reader, b = browser(), options?: Parameters<Reader['get']>[1]) => ({ b, r: await b.call('POST', '/api/auth/passkey', reader.get(await ask(b), options)) });

beforeAll(async () => {
  conn = connect(inject('appUrl'));
  const config = { adminCodeRequired: false, dev: true, port: 0, origin: ORIGIN, secureCookie: false, databaseUrl: '', key: Buffer.alloc(32, 7), mediaDir: '', smtpUrl: null, mailFrom: 'x' };
  app = await buildApp({ config, db: conn.db, mailer: { enabled: true, async send(m) { mails.push(m); } }, storage: diskStorage(mkdtempSync(join(tmpdir(), 'preveo-'))) });
  const passwordHash = await hashPassword(PASSWORD);
  for (const n of ['a', 'b', 'c', 'd', 'admin', 'lost']) id[n] = (await conn.db.insert(users).values({ email: mail(n), fullName: n, passwordHash }).returning())[0]!.id;
  for (const n of ['a', 'b', 'c', 'd', 'admin']) await createOrganization(conn.db, { name: `Clés ${n}`, adminUserId: id[n]! });
});
afterAll(async () => { await app.close(); await conn.close(); });

test('activer puis se connecter, sans code à 6 chiffres, et titulaire prévenu', async () => {
  const b = browser(); await b.login('a');
  const { secret } = (await b.call('POST', '/api/me/totp/start')).body;
  expect((await b.call('POST', '/api/me/totp/enable', { code: new TOTP({ secret: Secret.fromBase32(secret) }).generate() })).status).toBe(200);
  const reader = await register(b);
  expect(mails.at(-1)).toMatchObject({ to: mail('a'), subject: 'Connexion par Face ID ou empreinte activée' });
  expect((await browser().login('a')).code).toBe('code_required');
  const { b: phone, r } = await enter(reader); expect(r.status).toBe(200);
  expect((await phone.call('GET', '/api/me')).body.user.email).toBe(mail('a'));
  const [s] = await conn.db.select().from(sessions).where(eq(sessions.tokenHash, sha256(phone.token())));
  expect(s!.mfaAt).not.toBeNull(); expect(s!.isSharedDevice).toBe(false);
  const list = (await phone.call('GET', '/api/me/passkeys')).body;
  expect(list).toHaveLength(1); expect(list[0].lastUsedAt).not.toBeNull(); expect(JSON.stringify(list)).not.toContain(reader.id);
});

test('activation : session, mot de passe et bonne session obligatoires', async () => {
  expect((await browser().call('POST', '/api/me/passkeys/start', { password: PASSWORD })).status).toBe(401);
  const b = browser(); await b.login('b');
  expect((await b.call('POST', '/api/me/passkeys/start', { password: 'mauvais' })).code).toBe('invalid_password');
  const shared = browser(); await shared.login('b', { sharedDevice: true });
  expect((await shared.call('POST', '/api/me/passkeys/start', { password: PASSWORD })).code).toBe('passkey_shared');
  const o = (await b.call('POST', '/api/me/passkeys/start', { password: PASSWORD })).body, reader = new Reader();
  // La question d'une session ne sert ni à une autre session, ni à une connexion, ni l'inverse.
  const other = browser(); await other.login('b');
  expect((await other.call('POST', '/api/me/passkeys', reader.create(o))).code).toBe('passkey_refused');
  expect((await b.call('POST', '/api/me/passkeys', reader.create({ ...o, challenge: (await ask(b)).challenge }))).code).toBe('passkey_refused');
  for (const cheat of [{ origin: 'https://faux.exemple.test' }, { host: 'faux.exemple.test' }, { verified: false }]) {
    const again = (await b.call('POST', '/api/me/passkeys/start', { password: PASSWORD })).body;
    expect((await b.call('POST', '/api/me/passkeys', new Reader().create(again, cheat))).code, JSON.stringify(cheat)).toBe('passkey_refused');
  }
  expect((await b.call('GET', '/api/me/passkeys')).body).toEqual([]);
  // La même clé ne passe pas d'un compte à l'autre.
  await register(b, reader);
  const c = browser(); await c.login('c'); const mine = (await c.call('POST', '/api/me/passkeys/start', { password: PASSWORD })).body;
  expect((await c.call('POST', '/api/me/passkeys', reader.create(mine))).code).toBe('passkey_exists');
});

test('connexion : rejeu, fausse adresse, fausse signature, question périmée et copie refusés', async () => {
  const b = browser(); await b.login('c'); const reader = await register(b);
  for (const cheat of [{ origin: 'https://faux.exemple.test' }, { host: 'faux.exemple.test' }, { verified: false }, { key: new Reader().key }, { handle: b64(id.a!) }])
    expect((await enter(reader, browser(), cheat)).r.code, Object.keys(cheat)[0]).toBe('passkey_refused');
  expect((await enter(new Reader())).r.code).toBe('passkey_refused');
  const x = browser(), body = reader.get(await ask(x));
  const both = await Promise.all([x.call('POST', '/api/auth/passkey', body), browser().call('POST', '/api/auth/passkey', body)]);
  expect(both.map((r) => r.status).sort()).toEqual([200, 401]);
  expect((await browser().call('POST', '/api/auth/passkey', body)).code).toBe('passkey_refused');
  // Le compte de l'API ne peut pas modifier une question : une question périmée est donc écrite directement.
  await conn.db.insert(passkeyChallenges).values({ challenge: 'perimee', sessionId: null, expiresAt: new Date(Date.now() - 1000) });
  expect((await x.call('POST', '/api/auth/passkey', reader.get({ challenge: 'perimee' }))).code).toBe('passkey_refused');
  reader.counter = 5; expect((await enter(reader)).r.status).toBe(200);
  reader.counter = 4; expect((await enter(reader)).r.code).toBe('passkey_refused');
  expect((await browser().call('POST', '/api/auth/passkey', { response: { id: 'x' } })).code).toBe('invalid_input');
});

test('retirée, compte fermé ou mot de passe changé : la clé ne sert plus', async () => {
  const b = browser(); await b.login('d'); const first = await register(b), second = await register(b);
  const key = async (r: Reader) => (await conn.db.select().from(passkeys).where(eq(passkeys.credentialId, r.id)))[0]!;
  const stranger = browser(); await stranger.login('admin');
  expect((await stranger.call('DELETE', `/api/me/passkeys/${(await key(first)).id}`)).status).toBe(404);
  expect((await b.call('DELETE', `/api/me/passkeys/${(await key(first)).id}`)).status).toBe(200);
  expect((await enter(first)).r.code).toBe('passkey_refused'); expect((await enter(second)).r.status).toBe(200);
  await conn.db.update(users).set({ isActive: false }).where(eq(users.id, id.d!)); expect((await enter(second)).r.code).toBe('passkey_refused');
  await conn.db.update(users).set({ isActive: true }).where(eq(users.id, id.d!)); expect((await enter(second)).r.status).toBe(200);
  expect((await b.call('POST', '/api/me/password', { current: PASSWORD, next: 'une-autre-phrase-2027' })).status).toBe(200);
  expect((await enter(second)).r.code).toBe('passkey_refused');
  expect(await conn.db.select().from(passkeys).where(eq(passkeys.userId, id.d!))).toEqual([]);
});

test('téléphone perdu : la réinitialisation par un administrateur retire aussi la clé', async () => {
  const org = await createOrganization(conn.db, { name: 'Clés perdues', adminUserId: id.admin! });
  await withContext(conn.db, { organizationId: org.organizationId }, (tx) => tx.insert(organizationMembers).values({ organizationId: org.organizationId, userId: id.lost!, role: 'contributor', scope: 'all' }));
  const b = browser(); await b.login('lost'); const reader = await register(b);
  expect((await enter(reader)).r.status).toBe(200);
  const admin = browser(); await admin.login('admin');
  expect((await admin.call('POST', `/api/members/${id.lost}/reset-code?organization=${org.organizationId}`)).status).toBe(200);
  expect((await enter(reader)).r.code).toBe('passkey_refused'); expect((await b.call('GET', '/api/me')).status).toBe(401);
});
