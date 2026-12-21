import { randomUUID } from 'node:crypto';
import { canPerform, type ControlSchedule, checkImport, CODE_BOOKS, type CodeBook, IMPORT_VALUES, type ImportCheck, importCounts, type ImportRow, type ImportSection, type InventoryItem, type InventoryType } from '@preveo/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { sites } from '../db/schema.ts';
import { audit, inOrg, type OrgContext, requireOrg, type Services } from '../lib/context.ts';
import { sha256 } from '../lib/crypto.ts';
import { AppError, notFound } from '../lib/errors.ts';
import { insertRow, selectRows, updateRow } from '../lib/rows.ts';
import { applyMutation, ensureCatalog, refusal } from '../lib/sync.ts';

type Tx = Parameters<Parameters<typeof inOrg>[2]>[0];
const ENTITY: Record<ImportSection, string> = { SITES: 'site', VISITES: 'visit', CONSTATS: 'finding', ACTIONS: 'action', INVENTAIRE: 'inventory_item', PRODUITS: 'chemical', CONTROLES: 'inspection', A_TRIER: 'to_sort', NON_LUS: 'to_sort' };
const refOf = (r: ImportRow) => r.data.ref || r.data.fichier || `ligne-${r.line}`;
const fileSchema = z.object({ fileName: z.string().trim().min(1).max(200), text: z.string().min(1).max(2_000_000) });
const books = (s: string | undefined): CodeBook[] => (s ?? '').split(/\s+/).filter((b): b is CodeBook => (CODE_BOOKS as readonly string[]).includes(b));
const nul = (s: string | undefined) => (s ? s : null);
const map = <M extends Record<string, string>>(m: M, v: string | undefined, fallback: M[keyof M]) => (v && v in m ? m[v as keyof M] : fallback);

/** Ce que le fichier seul ne peut pas savoir : sites déjà connus, contrôles prévus, lignes déjà importées. */
async function resolve(tx: Tx, c: OrgContext, check: ImportCheck) {
  await ensureCatalog(tx, c);
  const types = await selectRows(tx, 'inventoryTypes', sql`t.deleted_at is null`);
  const schedules = await selectRows(tx, 'controlSchedules', sql`t.deleted_at is null and t.is_active`);
  const applied = new Map((await tx.execute<{ entity_type: string; external_ref: string; target_id: string }>(sql`select entity_type, external_ref, target_id from import_rows where company_id = ${c.companyId} and status = 'applied'`)).map((r) => [`${r.entity_type}/${r.external_ref}`, r.target_id]));
  const byRef = new Map(check.rows.map((r) => [r.data.ref, r]));
  const typeOf = (r: ImportRow | undefined) => types.find((t) => t.code === (r?.section === 'PRODUITS' ? 'CHEMICALS' : r?.data.type));
  /** Le contrôle du fichier, rattaché à un contrôle prévu pour ce type d'élément. */
  const scheduleFor = (r: ImportRow): ControlSchedule | null => {
    const type = typeOf(byRef.get(r.data.element));
    const list = schedules.filter((x) => x.typeId === type?.id && !x.itemId);
    const label = r.data.controle?.toLowerCase();
    return list.find((x) => x.label.toLowerCase() === label || x.controlCode.toLowerCase() === label) ?? (list.length === 1 ? list[0]! : null);
  };
  const skipped = new Set<ImportRow>();
  for (const r of check.rows) {
    if (applied.has(`${ENTITY[r.section]}/${refOf(r)}`) && r.section !== 'A_TRIER' && r.section !== 'NON_LUS') { skipped.add(r); continue; }
    if (r.status !== 'ready') continue;
    if (r.section === 'CONTROLES') {
      const s = scheduleFor(r);
      const by = r.data.realise_par ? map(IMPORT_VALUES.performer, r.data.realise_par, 'internal') : s?.performedBy;
      if (!s) { r.status = 'to_sort'; r.messages.push(`contrôle « ${r.data.controle || '?'} » : aucun contrôle prévu ne correspond`); }
      else if (!by || !canPerform(s.performedBy, by)) { r.status = 'to_sort'; r.messages.push(`« ${r.data.realise_par} » ne peut pas réaliser ce contrôle`); }
    }
  }
  // Un enfant dont le parent part dans « À trier » le suit.
  for (let again = true; again;) {
    again = false;
    for (const r of check.rows) for (const k of ['site', 'visite', 'constat', 'element']) {
      const p = byRef.get(r.data[k] ?? '');
      if (p && r.status === 'ready' && p.status === 'to_sort' && !skipped.has(p)) { r.status = 'to_sort'; r.messages.push(`${k} : la ligne ${r.data[k]} est à trier`); again = true; }
    }
  }
  return { types, applied, byRef, typeOf, scheduleFor, skipped };
}

export function importRoutes(app: FastifyInstance, s: Services) {
  const admin = (r: string) => r === 'admin';
  const summary = (check: ImportCheck, skipped: Set<ImportRow>) => ({
    head: check.head, errors: check.errors, counts: { ...importCounts(check), skipped: skipped.size },
    rows: check.rows.map((r) => ({ section: r.section, ref: refOf(r), line: r.line, status: skipped.has(r) ? 'skipped' : r.status, messages: r.messages, label: r.data.titre || r.data.nom || r.data.libelle || r.data.question || r.data.fichier || r.data.controle || '' })),
  });

  app.post('/api/import/preview', { bodyLimit: 3 * 1024 * 1024 }, async (req, reply) => {
    const c = await requireOrg(s, req, reply, admin);
    const b = fileSchema.parse(req.body);
    const check = checkImport(b.text);
    // Aperçu : rien du fichier n'est écrit (seul le catalogue des inventaires peut être créé, comme au premier chargement).
    return inOrg(s, c, async (tx) => { const r = await resolve(tx, c, check); return summary(check, r.skipped); });
  });

  app.post('/api/import', { bodyLimit: 3 * 1024 * 1024 }, async (req, reply) => {
    const c = await requireOrg(s, req, reply, admin);
    const b = fileSchema.parse(req.body);
    const check = checkImport(b.text);
    return inOrg(s, c, async (tx) => {
      const ctx = await resolve(tx, c, check);
      if (importCounts(check).blocked) throw new AppError(400, 'import_invalid');
      const hash = sha256(b.text);
      const batch = await insertRow(tx, c, 'importBatches', { fileName: b.fileName, fileSha256: hash, formatVersion: 1, status: 'applied', createdBy: c.userId, appliedAt: new Date().toISOString() });
      const ids = new Map<string, string>(); // ref du fichier → ligne de l'app
      for (const r of check.rows) { const t = ctx.applied.get(`${ENTITY[r.section]}/${refOf(r)}`); if (t && ctx.skipped.has(r)) ids.set(r.data.ref!, t); }
      // Tout ou rien : la première ligne refusée par les règles de l'app annule tout l'import.
      const write = async (r: ImportRow, entity: Parameters<typeof applyMutation>[3]['entity'], changes: Record<string, unknown>, rowId = randomUUID()) => {
        const res = await applyMutation(tx, c, null, { entity, rowId, base: null, op: 'write', changes } as Parameters<typeof applyMutation>[3]).catch((e: unknown) => ({ status: 'rejected' as const, code: refusal(e) }));
        if (res.status !== 'ok') throw new AppError(400, 'import_invalid', `${r.data.ref} (ligne ${r.line}) : ${'code' in res ? res.code : res.status}`);
        return rowId;
      };
      const done = async (r: ImportRow, target: string) => {
        ids.set(r.data.ref!, target);
        await insertRow(tx, c, 'importRows', { batchId: batch, entityType: ENTITY[r.section], externalRef: refOf(r), payload: r.data, sourceDocument: nul(r.data.source), status: 'applied', messages: r.messages, targetId: target });
      };
      const ready = (sec: ImportSection) => check.rows.filter((r) => r.section === sec && r.status === 'ready' && !ctx.skipped.has(r));
      const id = (ref: string | undefined) => (ref ? ids.get(ref) ?? null : null);

      const known = await tx.select({ id: sites.id, name: sites.name }).from(sites).where(and(eq(sites.companyId, c.companyId), isNull(sites.deletedAt)));
      for (const r of ready('SITES')) {
        const same = known.find((x) => x.name.toLowerCase() === r.data.nom!.toLowerCase());
        const site = same?.id ?? (await tx.insert(sites).values({ organizationId: c.organizationId, companyId: c.companyId, name: r.data.nom!, siteType: map(IMPORT_VALUES.siteType, r.data.type, 'autre'), street: nul(r.data.rue), postalCode: nul(r.data.code_postal), city: nul(r.data.commune) }).returning({ id: sites.id }))[0]!.id;
        await done(r, site);
      }
      const visitSite = new Map<string, string>();
      for (const r of ready('VISITES')) {
        const siteId = id(r.data.site)!;
        visitSite.set(r.data.ref!, siteId);
        await done(r, await write(r, 'visits', { siteId, visitKind: map(IMPORT_VALUES.visitKind, r.data.type, 'routine'), visitedAt: `${r.data.date}T12:00:00.000Z`, status: 'draft', checklistSnapshot: [], checklistAnswers: {}, summary: nul(r.data.resume), codeBooks: [], previousVisitId: null }));
        // L'auteur d'un ancien rapport n'a souvent pas de compte : son nom est gardé tel quel, hors synchro.
        if (r.data.auteur) await updateRow(tx, c, 'visits', ids.get(r.data.ref!)!, { importedAuthorName: r.data.auteur });
      }
      for (const r of ready('CONSTATS')) await done(r, await write(r, 'findings', { visitId: id(r.data.visite), title: r.data.titre, description: nul(r.data.description), severity: map(IMPORT_VALUES.severity, r.data.gravite, 'medium'), codeBooks: books(r.data.livre), legalRefCode: nul(r.data.reference_legale), status: map(IMPORT_VALUES.findingStatus, r.data.statut, 'open'), carriedFromId: null, checklistKey: null }));
      // Une visite ancienne est close une fois ses constats posés.
      for (const r of ready('VISITES')) await applyMutation(tx, c, null, { entity: 'visits', rowId: ids.get(r.data.ref!)!, base: 1, op: 'write', changes: { status: 'completed' } });

      const enable = async (type: InventoryType | undefined) => { if (type && !type.isEnabled) { await applyMutation(tx, c, null, { entity: 'inventoryTypes', rowId: type.id, base: type.revision, op: 'write', changes: { isEnabled: true } }); type.isEnabled = true; } };
      const items = new Map<string, Pick<InventoryItem, 'id' | 'typeId' | 'siteId'>>();
      const item = async (r: ImportRow, values: Record<string, unknown>) => {
        const type = ctx.typeOf(r);
        if (!type) throw new AppError(400, 'import_invalid', `${r.data.ref} : type inconnu`);
        await enable(type);
        const v = { typeId: type.id, siteId: id(r.data.site), location: nul(r.data.emplacement), status: 'in_service', statusReason: null, codeBooks: null, notes: null, internalNumber: null, brand: null, model: null, serialNumber: null, manufacturedOn: null, commissionedOn: null, expiresOn: null, ...values };
        const itemId = await write(r, 'inventoryItems', v);
        items.set(r.data.ref!, { id: itemId, typeId: type.id, siteId: v.siteId as string | null });
        return itemId;
      };
      for (const r of ready('INVENTAIRE')) await done(r, await item(r, { label: r.data.libelle, internalNumber: nul(r.data.numero), brand: nul(r.data.marque), model: nul(r.data.modele), serialNumber: nul(r.data.numero_serie), manufacturedOn: nul(r.data.date_fabrication), commissionedOn: nul(r.data.mise_en_service), expiresOn: nul(r.data.peremption), status: map(IMPORT_VALUES.itemStatus, r.data.etat, 'in_service') }));
      for (const r of ready('PRODUITS')) {
        const itemId = await item(r, { label: r.data.libelle });
        await write(r, 'chemicalDetails', { itemId, supplier: nul(r.data.fournisseur), casNumber: nul(r.data.cas), hazardCodes: r.data.mentions_danger ? r.data.mentions_danger.split(/\s+/) : [], isCmr: r.data.cmr === 'oui' ? true : r.data.cmr === 'non' ? false : null, usedFor: nul(r.data.usage), maxQuantity: r.data.quantite_max ? Number(r.data.quantite_max.replace(',', '.')) : null, quantityUnit: r.data.unite ? map(IMPORT_VALUES.unit, r.data.unite, 'L') : null, sdsRevisionOn: nul(r.data.fds_revision), sdsReceivedOn: nul(r.data.fds_recue), sdsLanguage: nul(r.data.fds_langue), sdsMediaId: null });
        await done(r, itemId);
      }
      for (const r of ready('ACTIONS')) {
        const element = r.data.element ? items.get(r.data.element) : undefined;
        const findingVisit = r.data.constat ? ctx.byRef.get(r.data.constat)?.data.visite : undefined;
        const siteId = id(r.data.site) ?? (findingVisit && visitSite.get(findingVisit)) ?? element?.siteId ?? null;
        await done(r, await write(r, 'actions', { title: r.data.titre, description: nul(r.data.description), findingId: id(r.data.constat), inventoryItemId: element?.id ?? id(r.data.element), siteId, assigneeName: nul(r.data.responsable), assigneeUserId: null, assigneeEmail: null, dueDate: nul(r.data.echeance), priority: map(IMPORT_VALUES.priority, r.data.priorite, 'medium'), status: map(IMPORT_VALUES.actionStatus, r.data.statut, 'open'), closureNote: r.data.statut === 'fait' ? nul(r.data.preuve) : null, codeBooks: [], measureType: null, legalRefCode: null, proofMediaId: null }));
      }
      // Un contrôle importé n'a pas de PDF dans l'app : il cite le rapport d'origine et reste marqué « import ».
      for (const r of ready('CONTROLES')) {
        const el = items.get(r.data.element!) ?? null;
        const schedule = ctx.scheduleFor(r)!;
        const types = ctx.types.find((t) => t.id === schedule.typeId);
        const inspectionId = await insertRow(tx, c, 'inspections', { typeId: schedule.typeId, siteId: el?.siteId ?? null, controlCode: schedule.controlCode, inspectedOn: r.data.date, performedBy: r.data.realise_par ? map(IMPORT_VALUES.performer, r.data.realise_par, 'internal') : schedule.performedBy, inspectorName: null, inspectorBody: nul(r.data.organisme), checklistSnapshot: [], summary: [r.data.remarques, r.data.fichier_rapport && `Rapport : ${r.data.fichier_rapport}`, r.data.source && `Source : ${r.data.source}`].filter(Boolean).join('\n') || null, codeBooks: types?.codeBooks ?? [], status: 'issued', origin: 'import', reportMediaId: null, issuedAt: new Date().toISOString(), supersedesId: null });
        await insertRow(tx, c, 'inspectionLines', { inspectionId, itemId: el?.id ?? id(r.data.element), answers: {}, result: map(IMPORT_VALUES.result, r.data.resultat, 'pass'), remarks: nul(r.data.remarques) });
        await done(r, inspectionId);
      }
      // Rien n'est jeté : le reste attend une décision.
      for (const r of check.rows) if (r.status === 'to_sort' && !ctx.skipped.has(r)) {
        await insertRow(tx, c, 'importRows', { batchId: batch, entityType: ENTITY[r.section], externalRef: refOf(r), payload: r.data, sourceDocument: nul(r.data.source), status: 'to_sort', messages: r.messages, targetId: null });
      }
      await audit(tx, c, 'create', 'import_batch', batch);
      return { ...summary(check, ctx.skipped), batchId: batch };
    });
  });

  app.get('/api/import', async (req, reply) => {
    const c = await requireOrg(s, req, reply, admin);
    return inOrg(s, c, async (tx) => ({
      toSort: (await tx.execute<{ id: string; entity_type: string; external_ref: string; payload: Record<string, string>; messages: string[]; source_document: string | null; file_name: string }>(sql`select r.id, r.entity_type, r.external_ref, r.payload, r.messages, r.source_document, b.file_name from import_rows r join import_batches b on b.id = r.batch_id where r.company_id = ${c.companyId} and r.status = 'to_sort' order by r.created_at, r.external_ref`))
        .map((r) => ({ id: r.id, entityType: r.entity_type, ref: r.external_ref, payload: r.payload, messages: r.messages, source: r.source_document, fileName: r.file_name })),
      batches: (await tx.execute<{ id: string; file_name: string; applied_at: string; applied: number; to_sort: number }>(sql`select b.id, b.file_name, b.applied_at, count(*) filter (where r.status = 'applied')::int as applied, count(*) filter (where r.status in ('to_sort','discarded'))::int as to_sort from import_batches b left join import_rows r on r.batch_id = b.id where b.company_id = ${c.companyId} and b.status = 'applied' group by b.id order by b.applied_at desc limit 50`))
        .map((b) => ({ id: b.id, fileName: b.file_name, appliedAt: b.applied_at, applied: b.applied, toSort: b.to_sort })),
    }));
  });

  /** « Écarter » : la personne a traité la ligne à la main ou décide de l'ignorer. Elle reste dans l'historique. */
  app.post('/api/import/rows/:id/discard', async (req, reply) => {
    const c = await requireOrg(s, req, reply, admin);
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const r = await inOrg(s, c, (tx) => tx.execute(sql`update import_rows set status = 'discarded', resolved_by = ${c.userId}, resolved_at = now() where id = ${id}::uuid and company_id = ${c.companyId} and status = 'to_sort' returning id`));
    if (!r.length) throw notFound();
    return { ok: true };
  });
}
