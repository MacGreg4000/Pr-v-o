import { randomUUID as uuid } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Changes, MutationResult, SyncPull, WritableName } from '@preveo/shared';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { afterAll, beforeAll, describe, expect, inject, test } from 'vitest';
import { buildApp } from '../src/app.ts';
import { connect, withContext } from '../src/db/client.ts';
import { createOrganization } from '../src/db/create-organization.ts';
import { accessGrants, organizationMembers, orgUnits, sites, users } from '../src/db/schema.ts';
import { hashPassword } from '../src/lib/crypto.ts';
import { diskStorage } from '../src/lib/storage.ts';

const ORIGIN = 'http://localhost:8088', PASSWORD = 'phrase-de-test-2027';
let app: FastifyInstance, conn: ReturnType<typeof connect>;
let admin: Device, editor: Device, boss: Device, reader: Device, north: Device, stranger: Device;
let siteA = '', siteB = '';

let ip = 1;
class Device {
  cookie = ''; id = ''; client = uuid(); ip = `10.1.0.${ip++}`;
  async login(email: string) {
    const r = await app.inject({ method: 'POST', url: '/api/auth/login', headers: { origin: ORIGIN }, remoteAddress: this.ip, payload: { email, password: PASSWORD } });
    expect(r.statusCode, r.body).toBe(200);
    this.cookie = `preveo_session=${r.cookies.find((c) => c.name === 'preveo_session')!.value}`;
    return this;
  }
  async call(method: 'GET' | 'POST' | 'PUT', url: string, payload?: object, type?: string) {
    const r = await app.inject({ method, url, headers: { origin: ORIGIN, cookie: this.cookie, ...(type ? { 'content-type': type } : {}) }, remoteAddress: this.ip, ...(payload ? { payload } : {}) });
    const json = r.headers['content-type']?.includes('json');
    return { status: r.statusCode, body: json ? r.json() : r.rawPayload, code: json ? r.json().error?.code : undefined };
  }
  async pull(since = 0, key = ''): Promise<SyncPull> { const r = await this.call('GET', `/api/sync?since=${since}&key=${key}`); expect(r.status, JSON.stringify(r.body)).toBe(200); return r.body; }
  async send(m: { entity: WritableName; rowId: string; base: number | null; op?: 'write' | 'delete'; changes?: object; id?: string }): Promise<MutationResult> {
    const r = await this.call('POST', '/api/sync', { clientId: this.client, mutations: [{ op: 'write', changes: {}, id: uuid(), ...m }] });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    return r.body.results[0];
  }
  async create<K extends WritableName>(entity: K, changes: Changes<K>) { const rowId = uuid(); const r = await this.send({ entity, rowId, base: null, changes }); expect(r, JSON.stringify(r)).toMatchObject({ status: 'ok' }); return rowId; }
  photo = (id: string, entityType: string, entityId: string, data: Buffer) => this.call('PUT', `/api/media/${id}?entityType=${entityType}&entityId=${entityId}`, data, 'image/png');
  pdf = (id: string, entityType: string, entityId: string) => this.call('PUT', `/api/media/${id}?entityType=${entityType}&entityId=${entityId}`, Buffer.from('%PDF-1.7 essai'), 'application/pdf');
}
async function signature(v: string) { const id = uuid(); expect((await editor.photo(id, 'signature', v, await sharp({ create: { width: 60, height: 40, channels: 4, background: 'black' } }).png().toBuffer())).status).toBe(200); return id; }
const visit = (siteId: string): Changes<'visits'> => ({ siteId, visitKind: 'routine', visitedAt: '2026-12-22T09:00:00.000Z', status: 'draft', checklistSnapshot: [{ key: 'p1', label: 'Sorties', codeBooks: ['III'] }], checklistAnswers: {}, codeBooks: [] });

beforeAll(async () => {
  conn = connect(inject('appUrl'));
  app = await buildApp({ config: { adminCodeRequired: false, dev: true, port: 0, origin: ORIGIN, secureCookie: false, databaseUrl: '', key: Buffer.alloc(32, 7), mediaDir: '', smtpUrl: null, mailFrom: 'x' }, db: conn.db, storage: diskStorage(mkdtempSync(join(tmpdir(), 'preveo-'))), mailer: { enabled: true, async send() { /* rien */ } } });
  const passwordHash = await hashPassword(PASSWORD);
  const user = async (n: string) => (await conn.db.insert(users).values({ email: `${n}@sync.exemple.test`, fullName: n, passwordHash }).returning())[0]!.id;
  const [adminId, editorId, bossId, readerId, northId, otherId] = [await user('admin'), await user('editor'), await user('boss'), await user('reader'), await user('north'), await user('other')];
  const org = await createOrganization(conn.db, { name: 'Gamma', adminUserId: adminId! });
  await createOrganization(conn.db, { name: 'Delta', adminUserId: otherId! });
  const base = { organizationId: org.organizationId, companyId: org.companyId };
  await withContext(conn.db, { userId: adminId!, organizationId: org.organizationId }, async (tx) => {
    const [a, b] = await tx.insert(sites).values([{ ...base, name: 'Nord', siteType: 'atelier' }, { ...base, name: 'Est', siteType: 'entrepot' }]).returning();
    siteA = a!.id; siteB = b!.id;
    const o = { organizationId: org.organizationId };
    await tx.insert(organizationMembers).values([{ ...o, userId: editorId!, role: 'editor', scope: 'all' }, { ...o, userId: bossId!, role: 'contributor', scope: 'all' }, { ...o, userId: readerId!, role: 'reader', scope: 'all' }, { ...o, userId: northId!, role: 'editor', scope: 'assigned' }]);
    await tx.insert(accessGrants).values({ ...base, userId: northId!, siteId: siteA, permission: 'write' });
    await tx.insert(orgUnits).values({ ...base, name: 'Production', kind: 'team', parentId: org.rootId, managerUserId: bossId! });
  });
  const open = async (n: string, id: string) => { const d = await new Device().login(`${n}@sync.exemple.test`); d.id = id; return d; };
  [admin, editor, boss, reader, north, stranger] = [await open('admin', adminId!), await open('editor', editorId!), await open('boss', bossId!), await open('reader', readerId!), await open('north', northId!), await open('other', otherId!)];
});
afterAll(async () => { await app.close(); await conn.close(); });

test("premier chargement : le catalogue d'inventaires est créé une seule fois, sans périodicité inventée", async () => {
  const [a, b] = await Promise.all([admin.pull(), editor.pull()]);
  expect(a.rows.inventoryTypes).toHaveLength(20);
  expect(a.rows.controlSchedules!.find((s) => s.controlCode === 'CMR_RISK')).toMatchObject({ periodicityMonths: 12, legalMaxMonths: 12 });
  expect(b.rows.inventoryTypes).toHaveLength(20);
  expect(a.rows.controlSchedules!.find((s) => s.controlCode === 'LIFTING_3M')).toMatchObject({ periodicityMonths: 3, legalMaxMonths: 3, legalRefCode: 'RGPT-281' });
  const ladders = a.rows.inventoryTypes!.find((t) => t.code === 'LADDERS')!;
  expect(a.rows.controlSchedules!.find((s) => s.typeId === ladders.id)).toMatchObject({ periodicityMonths: null });
  expect(JSON.stringify(a.rows)).not.toMatch(/organizationId|storageKey|sha256/);
});

describe('visite et rapport', () => {
  test('du brouillon au rapport figé', async () => {
    const v = await editor.create('visits', visit(siteA));
    const f = await editor.create('findings', { visitId: v, title: 'Protecteur absent', severity: 'high', codeBooks: ['IV'], status: 'open' });
    // Un brouillon reste entre éditeurs.
    expect((await reader.pull()).rows.visits?.some((x) => x.id === v)).toBeFalsy();
    expect((await reader.pull()).rows.findings?.some((x) => x.id === f)).toBeFalsy();
    expect((await north.pull()).rows.findings?.some((x) => x.id === f)).toBe(true);
    const picture = uuid(), png = await sharp({ create: { width: 60, height: 40, channels: 3, background: 'red' } }).png().toBuffer();
    expect((await editor.photo(picture, 'finding', f, png)).status).toBe(200);
    expect((await editor.photo(picture, 'finding', f, png)).status).toBe(200); // renvoi
    expect((await reader.call('GET', `/api/media/${picture}`)).status).toBe(404);
    expect((await stranger.call('GET', `/api/media/${picture}`)).status).toBe(404);
    expect((await editor.call('GET', `/api/media/${picture}`)).status).toBe(200);

    const before = await reader.pull();
    expect(await editor.send({ entity: 'visits', rowId: v, base: 1, changes: { status: 'completed' } })).toMatchObject({ status: 'ok' });
    const pdf = uuid();
    expect((await editor.pdf(pdf, 'report', v)).status).toBe(200);
    const r = await editor.create('visitReports', { visitId: v, pdfMediaId: pdf, issuedAt: '2026-12-22T10:00:00.000Z', signedByName: 'Marc L.', signedByRole: 'Chef', signedAt: '2026-12-22T10:00:00.000Z', signatureMediaId: await signature(v) });
    // La synchro partielle suffit : constats et photos arrivent avec leur visite.
    const after = await reader.pull(before.cursor, before.accessKey);
    expect(after.full).toBe(false);
    expect(after.rows.visits?.[0]?.id).toBe(v);
    expect(after.rows.findings?.[0]?.id).toBe(f);
    expect(after.rows.visitReports?.[0]).toMatchObject({ id: r, version: 1, signedByName: 'Marc L.' });
    expect(after.rows.mediaFiles?.map((m) => m.id)).toContain(picture);
    expect((await reader.call('GET', `/api/media/${pdf}`)).status).toBe(200);
    // Figé.
    expect(await editor.send({ entity: 'visitReports', rowId: r, base: 1, changes: { signedByName: 'Autre' } })).toMatchObject({ status: 'rejected', code: 'report_frozen' });
    expect(await editor.send({ entity: 'visitReports', rowId: uuid(), base: null, changes: { visitId: v, pdfMediaId: pdf, issuedAt: '2026-12-22T10:00:00.000Z', signedByName: 'Sans dessin', signedByRole: null, signedAt: null, signatureMediaId: null } })).toMatchObject({ code: 'signature_incomplete' });
    expect(await editor.send({ entity: 'findings', rowId: f, base: 1, changes: { title: 'Autre' } })).toMatchObject({ code: 'visit_closed' });
    expect(await editor.send({ entity: 'visits', rowId: v, base: null, op: 'delete' })).toMatchObject({ code: 'has_report' });
    expect(await editor.send({ entity: 'findings', rowId: f, base: 1, changes: { status: 'resolved' } })).toMatchObject({ status: 'ok' });
  });

  test('droits : lecteur, autre site, autre entreprise, autre auteur', async () => {
    const v = await editor.create('visits', visit(siteB));
    expect(await reader.send({ entity: 'visits', rowId: uuid(), base: null, changes: visit(siteA) })).toMatchObject({ code: 'forbidden' });
    expect(await north.send({ entity: 'visits', rowId: uuid(), base: null, changes: visit(siteB) })).toMatchObject({ code: 'forbidden' });
    expect((await north.pull()).rows.visits?.some((x) => x.id === v)).toBeFalsy();
    expect(await stranger.send({ entity: 'visits', rowId: v, base: 1, changes: { summary: 'x' } })).toMatchObject({ status: 'rejected' });
    expect(await stranger.send({ entity: 'visits', rowId: uuid(), base: null, changes: visit(siteA) })).toMatchObject({ status: 'rejected' });
    const own = await editor.create('visits', visit(siteA));
    expect(await north.send({ entity: 'visits', rowId: own, base: 1, changes: { summary: 'x' } })).toMatchObject({ code: 'forbidden' });
    expect(await admin.send({ entity: 'visits', rowId: own, base: 1, changes: { summary: 'x' } })).toMatchObject({ status: 'ok' });
    expect(await editor.send({ entity: 'visits', rowId: own, base: 2, changes: { inspectorUserId: admin.id } })).toMatchObject({ code: 'invalid_input' });
  });
});

describe('synchronisation', () => {
  test('même envoi deux fois : une seule écriture', async () => {
    const rowId = uuid(), id = uuid(), m = { id, entity: 'actions' as const, rowId, base: null, changes: { siteId: siteA, title: 'Une fois' } };
    expect(await editor.send(m)).toEqual(await editor.send(m));
    expect((await editor.pull()).rows.actions!.filter((a) => a.title === 'Une fois')).toHaveLength(1);
  });

  test('deux personnes : champs différents fusionnés, même champ mis de côté', async () => {
    const a = await editor.create('actions', { siteId: siteA, title: 'Garde-corps', priority: 'medium', status: 'open' });
    expect(await admin.send({ entity: 'actions', rowId: a, base: 1, changes: { dueDate: '2027-01-15' } })).toMatchObject({ status: 'ok' });
    expect(await editor.send({ entity: 'actions', rowId: a, base: 1, changes: { priority: 'low' } })).toMatchObject({ status: 'ok' });
    expect(await admin.send({ entity: 'actions', rowId: a, base: 2, changes: { title: 'Garde-corps mezzanine' } })).toMatchObject({ status: 'ok' });
    expect(await editor.send({ entity: 'actions', rowId: a, base: 2, changes: { title: 'Garde-corps quai', description: 'Côté est' } })).toMatchObject({ status: 'conflict' });
    const p = await editor.pull(), row = p.rows.actions!.find((x) => x.id === a)!;
    expect(row).toMatchObject({ title: 'Garde-corps mezzanine', description: 'Côté est', priority: 'low', dueDate: '2027-01-15' });
    const conflict = p.rows.syncConflicts!.find((x) => x.rowId === a)!;
    expect(conflict.rejectedValues).toEqual({ title: 'Garde-corps quai' });
    expect((await admin.pull()).rows.syncConflicts).toBeUndefined();
    expect((await editor.call('POST', `/api/sync/conflicts/${conflict.id}`, { apply: true })).status).toBe(200);
    const end = await editor.pull(p.cursor, p.accessKey);
    expect(end.rows.actions![0]!.title).toBe('Garde-corps quai');
    expect(end.rows.syncConflicts![0]!.deletedAt).not.toBeNull();
  });

  test("un appareil qui envoie plusieurs modifications à la suite n'est pas en conflit avec lui-même", async () => {
    const a = await editor.create('actions', { siteId: siteA, title: 'A' });
    for (const title of ['B', 'C', 'D']) expect(await editor.send({ entity: 'actions', rowId: a, base: 1, changes: { title } })).toMatchObject({ status: 'ok' });
    expect((await editor.pull()).rows.actions!.find((x) => x.id === a)!.title).toBe('D');
  });

  test('accès retiré : rechargement complet', async () => {
    const p = await editor.pull();
    expect((await editor.pull(p.cursor, 'ancienne-cle')).full).toBe(true);
    expect((await editor.pull(p.cursor, p.accessKey)).rows).toEqual({});
  });
});

describe('actions', () => {
  test('un responsable traite les siennes, et rien d’autre', async () => {
    const mine = await editor.create('actions', { siteId: siteA, title: 'Pour Boss', priority: 'high', assigneeUserId: boss.id });
    const other = await editor.create('actions', { siteId: siteA, title: 'Pas pour Boss' });
    expect(await boss.send({ entity: 'actions', rowId: mine, base: 1, changes: { status: 'done' } })).toMatchObject({ code: 'proof_required' });
    expect(await boss.send({ entity: 'actions', rowId: mine, base: 1, changes: { title: 'x' } })).toMatchObject({ code: 'forbidden' });
    expect(await boss.send({ entity: 'actions', rowId: other, base: 1, changes: { status: 'done' } })).toMatchObject({ code: 'forbidden' });
    expect(await boss.send({ entity: 'actions', rowId: mine, base: 1, changes: { status: 'done', closureNote: 'Remplacé' } })).toMatchObject({ status: 'ok' });
    const row = (await boss.pull()).rows.actions!.find((x) => x.id === mine)!;
    expect(row.closedAt).toBeTruthy();
    expect(await editor.send({ entity: 'actions', rowId: mine, base: 2, changes: { status: 'open' } })).toMatchObject({ status: 'ok' });
    expect((await boss.pull()).rows.actions!.find((x) => x.id === mine)!.closedAt).toBeNull();
    expect(await reader.send({ entity: 'actions', rowId: mine, base: 3, changes: { status: 'done' } })).toMatchObject({ code: 'forbidden' });
  });
});

describe('inventaires et échéances', () => {
  test('tournée : complète, avec rapport, puis figée', async () => {
    const p = await admin.pull(), type = p.rows.inventoryTypes!.find((t) => t.code === 'LADDERS')!;
    const item = await editor.create('inventoryItems', { typeId: type.id, siteId: siteA, internalNumber: 'E-01', label: 'Échelle 4 m', status: 'in_service' });
    expect(await editor.send({ entity: 'inventoryItems', rowId: uuid(), base: null, changes: { typeId: type.id, siteId: siteA, internalNumber: 'E-01', label: 'Doublon', status: 'in_service' } })).toMatchObject({ code: 'duplicate' });
    const tour = await editor.create('inspections', { typeId: type.id, siteId: siteA, controlCode: 'PERIODIC', inspectedOn: '2026-12-22', performedBy: 'internal', checklistSnapshot: [], codeBooks: ['IV'], status: 'draft', origin: 'app' });
    const line = await editor.create('inspectionLines', { inspectionId: tour, itemId: item, answers: { p1: 'nok' }, result: null });
    const pdf = uuid(); await editor.pdf(pdf, 'inspection', tour);
    expect(await editor.send({ entity: 'inspections', rowId: tour, base: 1, changes: { status: 'issued', reportMediaId: pdf } })).toMatchObject({ code: 'incomplete_inspection' });
    expect(await editor.send({ entity: 'inspectionLines', rowId: line, base: 1, changes: { result: 'fail', remarks: 'Fissure' } })).toMatchObject({ status: 'ok' });
    expect(await editor.send({ entity: 'inspections', rowId: tour, base: 1, changes: { status: 'issued', reportMediaId: pdf } })).toMatchObject({ status: 'ok' });
    expect(await editor.send({ entity: 'inspectionLines', rowId: line, base: 2, changes: { result: 'pass' } })).toMatchObject({ code: 'report_frozen' });
    expect((await reader.pull()).rows.inspectionLines?.some((l) => l.id === line)).toBe(true);
    const lifting = p.rows.inventoryTypes!.find((t) => t.code === 'LIFTING')!;
    expect(await editor.send({ entity: 'inspections', rowId: uuid(), base: null, changes: { typeId: lifting.id, siteId: siteA, controlCode: 'LIFTING_3M', inspectedOn: '2026-12-22', performedBy: 'internal', checklistSnapshot: [], codeBooks: [], status: 'draft', origin: 'app' } })).toMatchObject({ code: 'wrong_performer' });
  });

  test('délai légal : dépassement ou désactivation seulement avec un motif, administrateur seulement', async () => {
    const setting = { deadlineType: 'EVACUATION_DRILL', isEnabled: true, periodicityMonths: 18, leadDays: 0, reminderDays: 30 };
    expect(await editor.send({ entity: 'deadlineSettings', rowId: uuid(), base: null, changes: setting })).toMatchObject({ code: 'forbidden' });
    expect(await admin.send({ entity: 'deadlineSettings', rowId: uuid(), base: null, changes: setting })).toMatchObject({ code: 'reason_required' });
    const id = await admin.create('deadlineSettings', { ...setting, deadlineType: 'EVACUATION_DRILL', overrideReason: 'Décision écrite' });
    expect((await admin.pull()).rows.deadlineSettings!.find((s) => s.id === id)!.exceedsLegal).toBe(true);
    const s = (await admin.pull()).rows.controlSchedules!.find((x) => x.controlCode === 'LIFTING_3M')!;
    expect(await admin.send({ entity: 'controlSchedules', rowId: s.id, base: 1, changes: { periodicityMonths: 6 } })).toMatchObject({ code: 'reason_required' });
    expect(await admin.send({ entity: 'controlSchedules', rowId: s.id, base: 1, changes: { legalMaxMonths: 12 } })).toMatchObject({ code: 'invalid_input' });
  });

  test("réglages de l'accueil", async () => {
    expect((await reader.call('PUT', '/api/dashboard', { blocks: [{ key: 'late', visible: false }] })).status).toBe(200);
    expect((await reader.call('GET', '/api/dashboard')).body.blocks).toHaveLength(1);
    expect((await reader.call('PUT', '/api/dashboard', { blocks: null })).status).toBe(200);
    expect((await reader.call('GET', '/api/dashboard')).body.blocks).toBeNull();
  });
});

describe('relecture de sécurité', () => {
  test("une fiche liée ne change jamais de parent : pas de passage d'un site interdit à un site autorisé", async () => {
    const types = (await admin.pull()).rows.inventoryTypes!;
    const item = (siteId: string, code: string, label: string) => admin.create('inventoryItems', { typeId: types.find((t) => t.code === code)!.id, siteId, label, status: 'in_service' });
    const [secret, mine] = [await item(siteB, 'CHEMICALS', 'Solvant Est'), await item(siteA, 'CHEMICALS', 'Solvant Nord')];
    const sheet = await admin.create('chemicalDetails', { itemId: secret, supplier: 'Fournisseur Est', hazardCodes: ['H225'] });
    expect(await north.send({ entity: 'chemicalDetails', rowId: sheet, base: 1, changes: { itemId: mine } })).toMatchObject({ status: 'rejected', code: 'forbidden' });
    const ladders = types.find((t) => t.code === 'LADDERS')!.id;
    const [eb, ea] = [await item(siteB, 'LADDERS', 'Échelle Est'), await item(siteA, 'LADDERS', 'Échelle Nord')];
    const tour = (siteId: string) => admin.create('inspections', { typeId: ladders, siteId, controlCode: 'VISUEL', inspectedOn: '2026-12-22', performedBy: 'internal', checklistSnapshot: [], codeBooks: [], status: 'draft', origin: 'app' });
    const [tb, ta] = [await tour(siteB), await tour(siteA)];
    const line = await admin.create('inspectionLines', { inspectionId: tb, itemId: eb, answers: {}, result: 'pass' });
    expect(await north.send({ entity: 'inspectionLines', rowId: line, base: 1, changes: { inspectionId: ta, itemId: ea } })).toMatchObject({ status: 'rejected', code: 'forbidden' });
  });

  test('le PDF et la signature d\'un rapport émis ne se suppriment pas, et la signature vient de la visite', async () => {
    const v = await editor.create('visits', visit(siteA)), other = await editor.create('visits', visit(siteA));
    const pdf = uuid(), sign = await signature(v);
    expect((await editor.pdf(pdf, 'report', v)).status).toBe(200);
    const report = (signatureMediaId: string) => ({ visitId: v, pdfMediaId: pdf, issuedAt: '2026-12-22T10:00:00.000Z', signedByName: 'Marc L.', signedByRole: null, signedAt: null, signatureMediaId });
    expect(await editor.send({ entity: 'visitReports', rowId: uuid(), base: null, changes: report(await signature(other)) })).toMatchObject({ status: 'rejected', code: 'missing_link' });
    await editor.create('visitReports', report(sign));
    for (const id of [pdf, sign]) {
      expect(await editor.send({ entity: 'mediaFiles', rowId: id, base: 1, op: 'delete' })).toMatchObject({ status: 'rejected', code: 'report_frozen' });
      expect((await reader.call('GET', `/api/media/${id}`)).status).toBe(200);
    }
  });

  test("la preuve d'une action close reste, et vient de cette action", async () => {
    const png = await sharp({ create: { width: 20, height: 20, channels: 3, background: 'blue' } }).png().toBuffer();
    const make = () => editor.create('actions', { title: 'Remettre le carter', siteId: siteA, priority: 'urgent', status: 'open', codeBooks: [] });
    const [a, b] = [await make(), await make()], [pa, pb] = [uuid(), uuid()];
    expect((await editor.photo(pa, 'action', a, png)).status).toBe(200);
    expect((await editor.photo(pb, 'action', b, png)).status).toBe(200);
    expect(await editor.send({ entity: 'actions', rowId: a, base: 1, changes: { status: 'done', proofMediaId: pb } })).toMatchObject({ status: 'rejected', code: 'missing_link' });
    expect(await editor.send({ entity: 'actions', rowId: a, base: 1, changes: { status: 'done', proofMediaId: pa } })).toMatchObject({ status: 'ok' });
    expect(await editor.send({ entity: 'mediaFiles', rowId: pa, base: 1, op: 'delete' })).toMatchObject({ status: 'rejected', code: 'proof_required' });
    expect(await editor.send({ entity: 'mediaFiles', rowId: pb, base: 1, op: 'delete' })).toMatchObject({ status: 'ok' });
  });
});
