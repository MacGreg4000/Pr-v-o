import { z } from 'zod';
import { CODE_BOOKS, type ChecklistItem, type CodeBook, PERFORMERS, type Performer } from './catalog.ts';
import type { Role } from './model.ts';

export const VISIT_KINDS = ['routine', 'annual_survey', 'follow_up', 'workstation', 'incident', 'sepp_visit'] as const;
export const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
export const PRIORITIES = ['low', 'medium', 'high', 'urgent'] as const;
export const ACTION_STATUSES = ['open', 'in_progress', 'done', 'cancelled'] as const;
export const FINDING_STATUSES = ['open', 'action_planned', 'resolved', 'dismissed'] as const;
export const MEASURE_TYPES = ['avoid_risk', 'avoid_harm', 'limit_harm'] as const;
export const ITEM_STATUSES = ['in_service', 'out_of_service', 'retired'] as const;
export const RESULTS = ['pass', 'pass_with_remarks', 'fail'] as const;
export const DEADLINE_TYPES = ['ANNUAL_WORKPLACE_SURVEY', 'SITE_VISIT', 'SEPP_FIRST_VISIT', 'SEPP_PERIODIC_VISIT', 'SIPP_PERIODIC_REPORT', 'SIPP_ANNUAL_REPORT', 'PAA_SUBMISSION', 'PGP_RENEWAL', 'EVACUATION_DRILL'] as const;
export type DeadlineType = (typeof DEADLINE_TYPES)[number];
export type Answer = 'ok' | 'nok' | 'na';

type Base = { id: string; revision: number; syncVersion: number; createdAt: string; updatedAt: string; deletedAt: string | null };
type E<T extends readonly string[]> = T[number];
export type Visit = Base & { siteId: string; inspectorUserId: string; importedAuthorName: string | null; visitKind: E<typeof VISIT_KINDS>; previousVisitId: string | null; visitedAt: string; status: 'draft' | 'completed' | 'archived'; checklistSnapshot: ChecklistItem[]; checklistAnswers: Record<string, Answer>; summary: string | null; codeBooks: CodeBook[] };
export type Finding = Base & { visitId: string; carriedFromId: string | null; checklistKey: string | null; title: string; description: string | null; severity: E<typeof SEVERITIES>; codeBooks: CodeBook[]; legalRefCode: string | null; status: E<typeof FINDING_STATUSES> };
export type VisitReport = Base & { visitId: string; version: number; pdfMediaId: string; issuedAt: string; signedByName: string | null; signedByRole: string | null; signedAt: string | null; signatureMediaId: string | null };
export type Action = Base & { siteId: string | null; findingId: string | null; inventoryItemId: string | null; title: string; description: string | null; codeBooks: CodeBook[]; measureType: E<typeof MEASURE_TYPES> | null; legalRefCode: string | null; assigneeUserId: string | null; assigneeName: string | null; assigneeEmail: string | null; dueDate: string | null; priority: E<typeof PRIORITIES>; status: E<typeof ACTION_STATUSES>; closedAt: string | null; closureNote: string | null; proofMediaId: string | null; escalatedAt: string | null };
export type InventoryType = Base & { code: string; label: string; isEnabled: boolean; isCustom: boolean; codeBooks: CodeBook[] };
export type InventoryItem = Base & { typeId: string; siteId: string | null; internalNumber: string | null; label: string; location: string | null; brand: string | null; model: string | null; serialNumber: string | null; manufacturedOn: string | null; commissionedOn: string | null; expiresOn: string | null; status: E<typeof ITEM_STATUSES>; statusReason: string | null; codeBooks: CodeBook[] | null; notes: string | null };
export type Chemical = Base & { itemId: string; supplier: string | null; casNumber: string | null; hazardCodes: string[]; isCmr: boolean | null; usedFor: string | null; maxQuantity: number | null; quantityUnit: 'L' | 'kg' | 'm3' | 'piece' | null; sdsRevisionOn: string | null; sdsReceivedOn: string | null; sdsLanguage: string | null; sdsMediaId: string | null };
export type ControlSchedule = Base & { typeId: string; itemId: string | null; controlCode: string; label: string; performedBy: Performer; periodicityMonths: number | null; legalMaxMonths: number | null; basis: 'legal' | 'manufacturer' | 'company'; legalRefCode: string | null; overrideReason: string | null; reminderDays: number; isActive: boolean };
export type Inspection = Base & { typeId: string; siteId: string | null; controlCode: string; inspectedOn: string; performedBy: Performer; inspectorName: string | null; inspectorBody: string | null; checklistSnapshot: ChecklistItem[]; summary: string | null; codeBooks: CodeBook[]; status: 'draft' | 'issued'; origin: 'app' | 'external_report' | 'import'; reportMediaId: string | null; issuedAt: string | null; supersedesId: string | null };
export type InspectionLine = Base & { inspectionId: string; itemId: string; answers: Record<string, Answer>; result: E<typeof RESULTS> | null; remarks: string | null };
export type ChecklistTemplate = Base & { name: string; usage: 'visit' | 'inventory'; siteType: string | null; inventoryTypeCode: string | null; items: ChecklistItem[] };
export type DeadlineSetting = Base & { deadlineType: DeadlineType; siteId: string | null; isEnabled: boolean; periodicityMonths: number | null; leadDays: number; reminderDays: number; exceedsLegal: boolean; overrideReason: string | null };
export type DeadlineRecord = Base & { deadlineType: DeadlineType | 'OTHER'; siteId: string | null; periodKey: string; label: string | null; legalRefCode: string | null; dueDate: string; status: 'pending' | 'done' | 'not_applicable'; completedAt: string | null; notes: string | null };
export const MEDIA_ENTITIES = ['visit', 'finding', 'action', 'report', 'signature', 'inventory_item', 'inspection'] as const;
export type Media = Base & { entityType: E<typeof MEDIA_ENTITIES>; entityId: string; mimeType: string; sizeBytes: number | null; caption: string | null; uploadStatus: string };
export type SyncConflict = Base & { tableName: string; rowId: string; rejectedValues: Record<string, unknown>; resolvedAt: string | null };

export type Tables = {
  visits: Visit; findings: Finding; visitReports: VisitReport; actions: Action; inventoryTypes: InventoryType; inventoryItems: InventoryItem; chemicalDetails: Chemical;
  controlSchedules: ControlSchedule; inspections: Inspection; inspectionLines: InspectionLine; checklistTemplates: ChecklistTemplate; deadlineSettings: DeadlineSetting; legalDeadlines: DeadlineRecord; mediaFiles: Media; syncConflicts: SyncConflict;
};
export type EntityName = keyof Tables;

const id = z.uuid(), day = z.iso.date(), at = z.iso.datetime({ offset: true });
const text = (max = 200) => z.string().trim().max(max).nullable().transform((v) => v || null);
const title = z.string().trim().min(1).max(300);
const books = z.array(z.enum(CODE_BOOKS)).max(10);
const items = z.array(z.strictObject({ key: z.string().min(1).max(40), label: z.string().trim().min(1).max(300), codeBooks: books })).max(200);
const answers = z.record(z.string().max(40), z.enum(['ok', 'nok', 'na']));
const months = z.number().int().min(1).max(600).nullable();
const days = z.number().int().min(0).max(365);
const editors = (r: Role) => r === 'admin' || r === 'editor';
const admins = (r: Role) => r === 'admin';

/** Seuls ces champs peuvent être écrits par un appareil. Tout le reste est calculé par le serveur. */
export const WRITABLE = {
  visits: { by: editors, fields: z.strictObject({ siteId: id, visitKind: z.enum(VISIT_KINDS), previousVisitId: id.nullable(), visitedAt: at, status: z.enum(['draft', 'completed']), checklistSnapshot: items, checklistAnswers: answers, summary: text(20_000), codeBooks: books }) },
  findings: { by: editors, fields: z.strictObject({ visitId: id, carriedFromId: id.nullable(), checklistKey: text(40), title, description: text(10_000), severity: z.enum(SEVERITIES), codeBooks: books, legalRefCode: text(60), status: z.enum(FINDING_STATUSES) }) },
  visitReports: { by: editors, fields: z.strictObject({ visitId: id, pdfMediaId: id, issuedAt: at, signedByName: text(160), signedByRole: text(160), signedAt: at.nullable(), signatureMediaId: id.nullable() }) },
  actions: { by: (r: Role) => r !== 'reader', fields: z.strictObject({ siteId: id.nullable(), findingId: id.nullable(), inventoryItemId: id.nullable(), title, description: text(10_000), codeBooks: books, measureType: z.enum(MEASURE_TYPES).nullable(), legalRefCode: text(60), assigneeUserId: id.nullable(), assigneeName: text(160), assigneeEmail: z.email().max(254).or(z.literal('')).nullable().transform((v) => v || null), dueDate: day.nullable(), priority: z.enum(PRIORITIES), status: z.enum(ACTION_STATUSES), closureNote: text(4000), proofMediaId: id.nullable() }) },
  inventoryTypes: { by: admins, fields: z.strictObject({ code: z.string().regex(/^[A-Z][A-Z0-9_]*$/).max(40), label: title, isEnabled: z.boolean(), codeBooks: books }) },
  inventoryItems: { by: editors, fields: z.strictObject({ typeId: id, siteId: id.nullable(), internalNumber: text(60), label: title, location: text(), brand: text(), model: text(), serialNumber: text(), manufacturedOn: day.nullable(), commissionedOn: day.nullable(), expiresOn: day.nullable(), status: z.enum(ITEM_STATUSES), statusReason: text(500), codeBooks: books.nullable(), notes: text(4000) }) },
  chemicalDetails: { by: editors, fields: z.strictObject({ itemId: id, supplier: text(), casNumber: z.string().regex(/^\d{2,7}-\d{2}-\d$/).nullable(), hazardCodes: z.array(z.string().regex(/^(EUH|H)\d{3}[A-Za-z]{0,2}$/)).max(60), isCmr: z.boolean().nullable(), usedFor: text(500), maxQuantity: z.number().min(0).max(999_999_999).nullable(), quantityUnit: z.enum(['L', 'kg', 'm3', 'piece']).nullable(), sdsRevisionOn: day.nullable(), sdsReceivedOn: day.nullable(), sdsLanguage: text(20), sdsMediaId: id.nullable() }) },
  controlSchedules: { by: admins, fields: z.strictObject({ typeId: id, itemId: id.nullable(), controlCode: z.string().regex(/^[A-Z][A-Z0-9_]*$/).max(40), label: title, performedBy: z.enum(PERFORMERS), periodicityMonths: months, overrideReason: text(1000), reminderDays: days, isActive: z.boolean() }) },
  inspections: { by: editors, fields: z.strictObject({ typeId: id, siteId: id.nullable(), controlCode: z.string().max(40), inspectedOn: day, performedBy: z.enum(PERFORMERS), inspectorName: text(160), inspectorBody: text(160), checklistSnapshot: items, summary: text(10_000), codeBooks: books, status: z.enum(['draft', 'issued']), origin: z.enum(['app', 'external_report']), reportMediaId: id.nullable(), supersedesId: id.nullable() }) },
  inspectionLines: { by: editors, fields: z.strictObject({ inspectionId: id, itemId: id, answers, result: z.enum(RESULTS).nullable(), remarks: text(4000) }) },
  checklistTemplates: { by: editors, fields: z.strictObject({ name: title, usage: z.enum(['visit', 'inventory']), siteType: text(20), inventoryTypeCode: text(40), items }) },
  deadlineSettings: { by: admins, fields: z.strictObject({ deadlineType: z.enum(DEADLINE_TYPES), siteId: id.nullable(), isEnabled: z.boolean(), periodicityMonths: months, leadDays: days, reminderDays: days, overrideReason: text(1000) }) },
  legalDeadlines: { by: editors, fields: z.strictObject({ deadlineType: z.enum([...DEADLINE_TYPES, 'OTHER']), siteId: id.nullable(), periodKey: z.string().min(1).max(60), label: text(300), legalRefCode: text(60), dueDate: day, status: z.enum(['pending', 'done', 'not_applicable']), notes: text(4000) }) },
  mediaFiles: { by: (r: Role) => r !== 'reader', fields: z.strictObject({ caption: text(500) }) },
} as const satisfies Partial<Record<EntityName, { by: (r: Role) => boolean; fields: z.ZodObject }>>;
export type WritableName = keyof typeof WRITABLE;
export type Changes<K extends WritableName> = Partial<z.input<(typeof WRITABLE)[K]['fields']>>;

/** Un responsable (rôle « contributor ») ne touche que ces champs, sur les actions qui le concernent. */
export const CONTRIBUTOR_ACTION_FIELDS = ['status', 'closureNote', 'proofMediaId', 'assigneeUserId'] as const;
export const needsProof = (a: Pick<Action, 'priority'>) => a.priority === 'high' || a.priority === 'urgent';

export const syncPushSchema = z.object({
  clientId: id,
  mutations: z.array(z.object({ id, entity: z.enum(Object.keys(WRITABLE) as [WritableName, ...WritableName[]]), rowId: id, base: z.number().int().nullable(), op: z.enum(['write', 'delete']), changes: z.record(z.string(), z.unknown()) })).min(1).max(100),
});
export type Mutation = z.infer<typeof syncPushSchema>['mutations'][number];
export type MutationResult = { id: string; status: 'ok' | 'conflict' | 'rejected'; code?: string };
export type SyncPull = { cursor: number; accessKey: string; full: boolean; rows: { [K in EntityName]?: Tables[K][] } };
