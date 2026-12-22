import {
  type Action, canPerform, CONTRIBUTOR_ACTION_FIELDS, type EntityName, INVENTORY_CATALOG, inventoryDefinition, legalLimit, type Mutation, type MutationResult, needsProof, type SyncPull, type Tables, WRITABLE, type WritableName,
} from '@preveo/shared';
import { eq, type SQL, sql } from 'drizzle-orm';
import { ZodError } from 'zod';
import { pgCode, type Tx } from '../db/client.ts';
import { companies } from '../db/schema.ts';
import { audit, inOrg, type OrgContext, type Services } from './context.ts';
import { sha256 } from './crypto.ts';
import { AppError, forbidden, notFound } from './errors.ts';
import { actionNotices, type Notice, store, type Stored } from './notifications.ts';
import { insertRow, selectRows, TABLES, updateRow } from './rows.ts';

const isEditor = (c: OrgContext) => c.role === 'admin' || c.role === 'editor';
export const writesSite = (c: OrgContext, siteId: string | null) => c.scope === 'all' || (siteId !== null && c.grants.get(siteId) === 'write');
export const managedUsers = async (tx: Tx, c: OrgContext) => (await tx.execute<{ user_id: string }>(sql`select user_id from managed_users(${c.companyId}, ${c.userId})`)).map((r) => r.user_id).sort();

/** Ce que cette personne a le droit de lire. Utilisé par la synchro, les fichiers et l'IA : une seule règle. */
export function visibility(c: OrgContext, team: string[], since: number): Record<EntityName, SQL> {
  const list = (ids: string[]) => (ids.length ? sql`in (${sql.join(ids.map((i) => sql`${i}::uuid`), sql`, `)})` : sql`in (null)`);
  const sites = list([...c.grants.keys()]);
  const site = (col: SQL) => (c.scope === 'all' ? sql`true` : sql`${col} ${sites}`);
  const own = sql`t.company_id = ${c.companyId}`;
  const fresh = sql`t.sync_version > ${since}`;
  // Un parent qui change peut rendre ses enfants visibles : ils repartent avec lui.
  const child = (table: string, on: SQL, visible: SQL) => sql`${own} and exists (select 1 from ${sql.identifier(table)} p where ${on} and ${visible} and (${fresh} or p.sync_version > ${since}))`;
  const editor = isEditor(c);
  const reported = editor ? sql`true` : sql`(p.status <> 'draft' or exists (select 1 from visit_reports r where r.visit_id = p.id))`;
  const visit = sql`${site(sql`p.site_id`)} and ${reported}`;
  const finished = sql`${site(sql`p.site_id`)} and ${editor ? sql`true` : sql`p.status <> 'draft'`}`;
  const item = site(sql`p.site_id`);
  const actionOn = (a: SQL) => sql`(${site(sql`${a}.site_id`)} or ${a}.assignee_user_id ${list([c.userId, ...team])})`;
  const base = sql`${own} and ${fresh}`;
  return {
    visits: sql`${base} and ${site(sql`t.site_id`)} and ${editor ? sql`true` : sql`(t.status <> 'draft' or exists (select 1 from visit_reports r where r.visit_id = t.id))`}`,
    findings: child('visits', sql`p.id = t.visit_id`, finished),
    visitReports: child('visits', sql`p.id = t.visit_id`, site(sql`p.site_id`)),
    actions: sql`${base} and ${actionOn(sql`t`)}`,
    inventoryTypes: base, checklistTemplates: sql`t.organization_id = ${c.organizationId} and ${fresh}`, deadlineSettings: base,
    controlSchedules: sql`${base} and (t.item_id is null or exists (select 1 from inventory_items p where p.id = t.item_id and ${item}))`,
    inventoryItems: sql`${base} and ${site(sql`t.site_id`)}`,
    chemicalDetails: child('inventory_items', sql`p.id = t.item_id`, item),
    inspections: sql`${base} and ${site(sql`t.site_id`)} and ${editor ? sql`true` : sql`t.status <> 'draft'`}`,
    inspectionLines: child('inspections', sql`p.id = t.inspection_id`, finished),
    legalDeadlines: sql`${base} and (t.site_id is null or ${site(sql`t.site_id`)})`,
    syncConflicts: sql`${base} and t.user_id = ${c.userId}`,
    mediaFiles: sql`${own} and t.upload_status = 'stored' and (
      (t.entity_type in ('visit','report','signature') and exists (select 1 from visits p where p.id = t.entity_id and ${visit} and (${fresh} or p.sync_version > ${since})))
      or (t.entity_type = 'finding' and exists (select 1 from findings f join visits p on p.id = f.visit_id where f.id = t.entity_id and ${finished} and (${fresh} or p.sync_version > ${since})))
      or (t.entity_type = 'action' and ${fresh} and exists (select 1 from actions p where p.id = t.entity_id and ${actionOn(sql`p`)}))
      or (t.entity_type = 'inventory_item' and ${fresh} and exists (select 1 from inventory_items p where p.id = t.entity_id and ${item}))
      or (t.entity_type = 'inspection' and exists (select 1 from inspections p where p.id = t.entity_id and ${finished} and (${fresh} or p.sync_version > ${since}))))`,
  };
}

/** Types d'inventaire et contrôles fournis, créés une seule fois par entreprise. */
export async function ensureCatalog(tx: Tx, c: OrgContext) {
  const [n] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from inventory_types where company_id = ${c.companyId}`);
  if (n!.n > 0) return;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${c.companyId}, 1))`);
  const [again] = await tx.execute<{ n: number }>(sql`select count(*)::int as n from inventory_types where company_id = ${c.companyId}`);
  if (again!.n > 0) return;
  for (const d of INVENTORY_CATALOG) {
    const typeId = await insertRow(tx, c, 'inventoryTypes', { code: d.code, label: d.label, isEnabled: d.enabled, isCustom: false, codeBooks: [d.book], customFields: [] });
    for (const k of d.controls) await insertRow(tx, c, 'controlSchedules', { typeId, controlCode: k.code, label: k.label, performedBy: k.by, periodicityMonths: k.months, legalMaxMonths: k.legalMax ?? null, basis: k.basis, legalRefCode: k.ref, reminderDays: 30, isActive: true });
  }
}

export async function pull(s: Services, c: OrgContext, since: number, knownKey: string | null): Promise<SyncPull> {
  return inOrg(s, c, async (tx) => {
    await ensureCatalog(tx, c);
    const team = await managedUsers(tx, c);
    const accessKey = sha256(JSON.stringify([c.userId, c.role, c.scope, [...c.grants].sort(), team])).slice(0, 24);
    // Le compteur est lu d'abord : tout ce qui le suit reviendra à la prochaine synchro.
    const [counter] = await tx.execute<{ v: string }>(sql`select last_version::text as v from sync_counters where organization_id = ${c.organizationId}`);
    const full = knownKey !== accessKey || since <= 0;
    const visible = visibility(c, team, full ? -1 : since);
    const rows: Record<string, unknown[]> = {};
    for (const entity of Object.keys(TABLES) as EntityName[]) {
      const found = await selectRows(tx, entity, full ? sql`${visible[entity]} and t.deleted_at is null` : visible[entity]);
      if (found.length) rows[entity] = found;
    }
    return { cursor: Number(counter?.v ?? 0), accessKey, full, rows: rows as SyncPull['rows'] };
  });
}

type Row = Record<string, unknown> & { id: string; revision: number; deletedAt: string | null };
const one = async <K extends EntityName>(tx: Tx, c: OrgContext, entity: K, id: unknown): Promise<Tables[K]> => {
  const [r] = await selectRows(tx, entity, sql`t.id = ${String(id)}::uuid and t.company_id = ${c.companyId} and t.deleted_at is null`);
  if (!r) throw new AppError(400, 'missing_link');
  return r;
};

/** Droits et règles propres à chaque type d'élément. Renvoie les champs calculés par le serveur. */
async function guard(tx: Tx, c: OrgContext, entity: WritableName, before: Row | null, next: Record<string, unknown>, changes: Record<string, unknown>, op: Mutation['op']): Promise<Record<string, unknown>> {
  const only = (...allowed: string[]) => Object.keys(changes).every((k) => allowed.includes(k)) && op === 'write';
  const needSite = (siteId: unknown) => { if (!writesSite(c, (siteId as string | null) ?? null)) throw forbidden(); };
  switch (entity) {
    case 'visits': {
      needSite(next.siteId); if (before) needSite(before.siteId);
      if (before && before.inspectorUserId !== c.userId && c.role !== 'admin') throw forbidden();
      if (op === 'delete') {
        const [r] = await selectRows(tx, 'visitReports', sql`t.visit_id = ${before!.id}::uuid`, sql`limit 1`);
        if (r) throw new AppError(409, 'has_report');
      } else if (before && before.status !== 'draft' && !only('status')) throw new AppError(409, 'visit_closed');
      return before ? {} : { inspectorUserId: c.userId };
    }
    case 'findings': {
      const visit = await one(tx, c, 'visits', next.visitId);
      needSite(visit.siteId);
      if (before && before.visitId !== next.visitId) throw forbidden();
      if (visit.status !== 'draft' && !(before && only('status'))) throw new AppError(409, 'visit_closed');
      return {};
    }
    case 'visitReports': {
      if (before) throw new AppError(409, 'report_frozen');
      if (!next.signedByName !== !next.signatureMediaId) throw new AppError(400, 'signature_incomplete');
      const visit = await one(tx, c, 'visits', next.visitId);
      needSite(visit.siteId);
      const pdf = await one(tx, c, 'mediaFiles', next.pdfMediaId);
      if (pdf.entityType !== 'report' || pdf.entityId !== visit.id) throw new AppError(400, 'missing_link');
      if (next.signatureMediaId) {
        const sign = await one(tx, c, 'mediaFiles', next.signatureMediaId);
        if (sign.entityType !== 'signature' || sign.entityId !== visit.id) throw new AppError(400, 'missing_link');
      }
      const [v] = await tx.execute<{ n: number }>(sql`select coalesce(max(version), 0)::int + 1 as n from visit_reports where visit_id = ${visit.id}`);
      return { version: v!.n, signedAt: next.signedByName ? (next.signedAt ?? new Date().toISOString()) : null };
    }
    case 'actions': {
      if (c.role === 'contributor') {
        const team = [c.userId, ...(await managedUsers(tx, c))];
        if (!before || op === 'delete' || !team.includes(before.assigneeUserId as string) || !only(...CONTRIBUTOR_ACTION_FIELDS)) throw forbidden();
        if ('assigneeUserId' in changes && !team.includes(changes.assigneeUserId as string)) throw forbidden();
      } else { needSite(next.siteId); if (before) needSite(before.siteId); }
      if (changes.assigneeUserId) {
        const [m] = await tx.execute(sql`select 1 from organization_members where organization_id = ${c.organizationId} and user_id = ${String(changes.assigneeUserId)}::uuid and revoked_at is null`);
        if (!m) throw new AppError(400, 'missing_link');
      }
      if (changes.proofMediaId) {
        const proof = await one(tx, c, 'mediaFiles', changes.proofMediaId);
        if (proof.entityType !== 'action' || proof.entityId !== before?.id) throw new AppError(400, 'missing_link');
      }
      const status = (next.status ?? 'open') as Action['status'];
      if (status === 'done' && needsProof({ priority: 'medium', ...next } as Action) && !next.closureNote && !next.proofMediaId) throw new AppError(400, 'proof_required');
      const closed = status === 'done' || status === 'cancelled';
      const wasClosed = before && (before.status === 'done' || before.status === 'cancelled');
      return closed === Boolean(wasClosed) ? {} : { closedAt: closed ? new Date().toISOString() : null };
    }
    case 'inventoryItems': needSite(next.siteId); if (before) needSite(before.siteId); return {};
    // Changer de parent ferait passer une fiche d'un site interdit à un site autorisé.
    case 'chemicalDetails': if (before && before.itemId !== next.itemId) throw forbidden(); needSite((await one(tx, c, 'inventoryItems', next.itemId)).siteId); return {};
    case 'inspections': {
      needSite(next.siteId); if (before) needSite(before.siteId);
      if (before?.status === 'issued') throw new AppError(409, 'report_frozen');
      const schedules = await selectRows(tx, 'controlSchedules', sql`t.type_id = ${String(next.typeId)}::uuid and t.control_code = ${String(next.controlCode)} and t.deleted_at is null`);
      if (schedules.length && !schedules.some((x) => canPerform(x.performedBy, next.performedBy as typeof x.performedBy))) throw new AppError(400, 'wrong_performer');
      if (next.status !== 'issued') return {};
      const [l] = await tx.execute<{ n: number; open: number }>(sql`select count(*)::int as n, (count(*) filter (where result is null))::int as open from inspection_lines where inspection_id = ${before?.id ?? null}::uuid and deleted_at is null`);
      if (!l?.n || l.open) throw new AppError(400, 'incomplete_inspection');
      const pdf = await one(tx, c, 'mediaFiles', next.reportMediaId);
      if (pdf.entityId !== before!.id) throw new AppError(400, 'missing_link');
      return { issuedAt: new Date().toISOString() };
    }
    case 'inspectionLines': {
      if (before && (before.inspectionId !== next.inspectionId || before.itemId !== next.itemId)) throw forbidden();
      const parent = await one(tx, c, 'inspections', next.inspectionId);
      needSite(parent.siteId);
      if (parent.status === 'issued') throw new AppError(409, 'report_frozen');
      const item = await one(tx, c, 'inventoryItems', next.itemId);
      if (item.typeId !== parent.typeId) throw new AppError(400, 'missing_link');
      return {};
    }
    case 'legalDeadlines': {
      needSite(next.siteId); if (before) needSite(before.siteId);
      const done = next.status === 'done';
      return done === (before?.status === 'done') ? {} : { completedAt: done ? new Date().toISOString() : null };
    }
    case 'deadlineSettings': {
      const [company] = await tx.select().from(companies).where(eq(companies.id, c.companyId));
      const limit = legalLimit(next.deadlineType as Tables['deadlineSettings']['deadlineType'], company!);
      const exceedsLegal = limit !== null && typeof next.periodicityMonths === 'number' && next.periodicityMonths > limit;
      if ((exceedsLegal || next.isEnabled === false) && !next.overrideReason) throw new AppError(400, 'reason_required');
      return { exceedsLegal, changedBy: c.userId };
    }
    case 'controlSchedules': {
      if (before) { if (typeof next.periodicityMonths === 'number' && before.legalMaxMonths && next.periodicityMonths > (before.legalMaxMonths as number) && !next.overrideReason) throw new AppError(400, 'reason_required'); return {}; }
      const type = await one(tx, c, 'inventoryTypes', next.typeId);
      const known = inventoryDefinition(type.code)?.controls.find((k) => k.code === next.controlCode);
      const max = known?.legalMax ?? null;
      if (max && typeof next.periodicityMonths === 'number' && next.periodicityMonths > max && !next.overrideReason) throw new AppError(400, 'reason_required');
      return { legalMaxMonths: max, basis: known?.basis ?? 'company', legalRefCode: known?.ref ?? null };
    }
    case 'inventoryTypes':
      if (before && 'code' in changes && changes.code !== before.code) throw forbidden();
      return before ? {} : { isCustom: true, customFields: [] };
    case 'mediaFiles':
      if (!before) throw notFound();
      await mediaParent(tx, c, before.entityType as string, before.entityId as string);
      if (op === 'delete') {
        // Ce qu'un rapport émis ou une clôture cite fait foi : le fichier reste.
        const [cited] = await tx.execute<{ code: string }>(sql`select 'report_frozen' as code from visit_reports where pdf_media_id = ${before.id}::uuid or signature_media_id = ${before.id}::uuid
          union all select 'proof_required' from actions where proof_media_id = ${before.id}::uuid and status = 'done' and deleted_at is null limit 1`);
        if (cited) throw new AppError(409, cited.code);
      }
      return {};
    case 'checklistTemplates': return {};
  }
}

/** Vérifie que la personne peut joindre un fichier à cet élément. */
export async function mediaParent(tx: Tx, c: OrgContext, entityType: string, entityId: string) {
  if (entityType === 'action') {
    const a = await one(tx, c, 'actions', entityId);
    if (c.role === 'contributor') { if (![c.userId, ...(await managedUsers(tx, c))].includes(a.assigneeUserId ?? '')) throw forbidden(); return; }
    if (!isEditor(c) || !writesSite(c, a.siteId)) throw forbidden();
    return;
  }
  if (!isEditor(c)) throw forbidden();
  let siteId: string | null;
  if (entityType === 'inventory_item') siteId = (await one(tx, c, 'inventoryItems', entityId)).siteId;
  else if (entityType === 'inspection') { const i = await one(tx, c, 'inspections', entityId); if (i.status === 'issued') throw new AppError(409, 'report_frozen'); siteId = i.siteId; }
  else {
    const visit = await one(tx, c, 'visits', entityType === 'finding' ? (await one(tx, c, 'findings', entityId)).visitId : entityId);
    if (visit.status !== 'draft' && entityType !== 'report' && entityType !== 'signature') throw new AppError(409, 'visit_closed');
    siteId = visit.siteId;
  }
  if (!writesSite(c, siteId)) throw forbidden();
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Applique une modification dans la transaction en cours. Jamais « dernier arrivé gagne ». */
export async function applyMutation(tx: Tx, c: OrgContext, clientId: string | null, m: Omit<Mutation, 'id'>, notices?: Notice[]): Promise<Omit<MutationResult, 'id'>> {
  const spec = WRITABLE[m.entity];
  if (!spec.by(c.role)) throw forbidden();
  const table = TABLES[m.entity];
  const changes = (spec.fields.partial() as { parse(v: unknown): Record<string, unknown> }).parse(m.op === 'delete' ? {} : m.changes);
  const [before = null] = (await selectRows(tx, m.entity, sql`t.id = ${m.rowId}::uuid`, sql`for update`)) as unknown as Row[];
  if (!before && m.op === 'delete') return { status: 'ok' };
  if (!before && m.base !== null) throw notFound();
  if (before?.deletedAt) { if (m.op === 'delete') return { status: 'ok' }; throw notFound(); }

  const refused: Record<string, unknown> = {};
  if (before && m.base !== null && m.base < before.revision) {
    const others = await tx.execute<{ f: string }>(sql`select distinct unnest(changed_fields) as f from row_revisions where table_name = ${table} and row_id = ${m.rowId}::uuid and revision > ${m.base} and client_id is distinct from ${clientId}::uuid`);
    const touched = new Set(others.map((o) => o.f));
    if (m.op === 'delete' && touched.size) refused.deleted = true;
    for (const k of Object.keys(changes)) if (touched.has(k) && !same(changes[k], before[k])) { refused[k] = changes[k]; delete changes[k]; }
  }
  if (Object.keys(refused).length) await insertRow(tx, c, 'syncConflicts', { tableName: m.entity, rowId: m.rowId, baseRevision: m.base, rejectedValues: refused, userId: c.userId });
  const result = { status: Object.keys(refused).length ? 'conflict' : 'ok' } as const;
  if (refused.deleted || (before && m.op === 'write' && !Object.keys(changes).length)) return result;

  const extra = await guard(tx, c, m.entity, before, { ...before, ...changes }, changes, m.op);
  if (m.op === 'delete') await updateRow(tx, c, m.entity, m.rowId, { deletedAt: new Date().toISOString() });
  else if (before) await updateRow(tx, c, m.entity, m.rowId, { ...changes, ...extra });
  else await insertRow(tx, c, m.entity, { ...changes, ...extra, id: m.rowId });
  if (before) await tx.execute(sql`insert into row_revisions (organization_id, table_name, row_id, revision, changed_fields, user_id, client_id)
    values (${c.organizationId}, ${table}, ${m.rowId}::uuid, ${before.revision + 1}, ${sql`array(select jsonb_array_elements_text(${JSON.stringify(m.op === 'delete' ? ['deletedAt'] : Object.keys(changes))}::text::jsonb))`}, ${c.userId}, ${clientId}::uuid)`);
  await audit(tx, c, m.op === 'delete' ? 'delete' : before ? 'update' : 'create', table, m.rowId);
  if (notices && m.entity === 'actions' && m.op === 'write') notices.push(...await actionNotices(tx, c, m.rowId, before as Action | null, { status: 'open', dueDate: null, ...before, ...changes } as Action));
  return result;
}

export async function push(s: Services, c: OrgContext, clientId: string, m: Mutation, stored: Stored[]): Promise<MutationResult> {
  try {
    const fresh: Stored[] = [];
    const done = await inOrg(s, c, async (tx) => {
      const notices: Notice[] = [];
      const [seen] = await tx.execute<{ result: MutationResult }>(sql`select result from sync_mutations where id = ${m.id}::uuid`);
      if (seen) return seen.result;
      const result: MutationResult = { id: m.id, ...(await applyMutation(tx, c, clientId, m, notices)) };
      fresh.push(...await store(tx, c.organizationId, notices));
      await tx.execute(sql`insert into sync_mutations (id, organization_id, user_id, result) values (${m.id}::uuid, ${c.organizationId}, ${c.userId}, ${JSON.stringify(result)}::text::jsonb)`);
      return result;
    });
    // Seulement une fois l'enregistrement confirmé : pas de signal pour un changement annulé.
    stored.push(...fresh);
    return done;
  } catch (e) { return { id: m.id, status: 'rejected', code: refusal(e) }; }
}
/** Une erreur prévue devient un refus expliqué ; une panne reste une panne, et l'appareil réessaiera. */
export function refusal(e: unknown): string {
  if (e instanceof AppError) return e.code;
  if (e instanceof ZodError) return 'invalid_input';
  const code = pgCode(e);
  if (code === '23503') return 'missing_link';
  if (code === '23505') return 'duplicate';
  if (code?.startsWith('23') || code?.startsWith('22')) return 'invalid_input';
  throw e;
}
