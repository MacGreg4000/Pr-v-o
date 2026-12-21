import { CMR_ONLY, type CodeBook, inventoryDefinition } from './catalog.ts';
import type { Chemical, ChecklistTemplate, ControlSchedule, DeadlineRecord, DeadlineSetting, DeadlineType, Inspection, InspectionLine, InventoryItem, InventoryType, Visit } from './domain.ts';
import { parseLegalRef } from './legal-refs.ts';
import type { Company, Site } from './model.ts';

export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
/** Fin de mois respectée : 31 janvier + 1 mois = 28 ou 29 février, comme PostgreSQL. */
export function addMonths(day: string, n: number) {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}
export const bookOf = (ref: string | null): CodeBook | null => (ref ? (parseLegalRef(ref)?.code.replace('ANN-', '').split('.')[0] as CodeBook | undefined) ?? null : null);

/* ---- Contrôles d'inventaire : même calcul que la vue inventory_overview ---- */
export const CONTROL_STATES = ['overdue', 'failed', 'never_done', 'due_soon', 'periodicity_missing', 'up_to_date', 'no_control'] as const;
export type ControlState = (typeof CONTROL_STATES)[number];
export type ControlRow = { key: string; item: InventoryItem; type: InventoryType; schedule: ControlSchedule | null; codeBooks: CodeBook[]; last: { inspection: Inspection; result: InspectionLine['result'] } | null; nextDueOn: string | null; state: ControlState };
type InventoryData = { inventoryItems: InventoryItem[]; inventoryTypes: InventoryType[]; controlSchedules: ControlSchedule[]; inspections: Inspection[]; inspectionLines: InspectionLine[]; chemicalDetails?: Chemical[] };

export function controlRows(d: InventoryData, today: string): ControlRow[] {
  const types = new Map(d.inventoryTypes.filter((t) => t.isEnabled).map((t) => [t.id, t]));
  const replaced = new Set(d.inspections.filter((i) => i.status === 'issued' && i.supersedesId).map((i) => i.supersedesId));
  const issued = new Map(d.inspections.filter((i) => i.status === 'issued' && !replaced.has(i.id)).map((i) => [i.id, i]));
  const done = new Map<string, NonNullable<ControlRow['last']>[]>();
  for (const line of d.inspectionLines) {
    const inspection = issued.get(line.inspectionId);
    if (!inspection) continue;
    const key = `${line.itemId}/${inspection.controlCode}`;
    done.set(key, [...(done.get(key) ?? []), { inspection, result: line.result }]);
  }
  const newest = (a: NonNullable<ControlRow['last']>, b: NonNullable<ControlRow['last']>) => b.inspection.inspectedOn.localeCompare(a.inspection.inspectedOn) || (b.inspection.issuedAt ?? '').localeCompare(a.inspection.issuedAt ?? '');
  const cmr = new Set((d.chemicalDetails ?? []).filter((c) => c.isCmr).map((c) => c.itemId));
  const rows: ControlRow[] = [];
  for (const item of d.inventoryItems) {
    const type = types.get(item.typeId);
    if (!type || item.status !== 'in_service') continue;
    const own = d.controlSchedules.filter((s) => s.itemId === item.id);
    const schedules = [...own, ...d.controlSchedules.filter((s) => s.typeId === type.id && !s.itemId && !own.some((o) => o.controlCode === s.controlCode))].filter((s) => s.isActive && (s.controlCode !== CMR_ONLY || cmr.has(item.id)));
    const common = { item, type, codeBooks: item.codeBooks ?? type.codeBooks };
    if (!schedules.length) rows.push({ ...common, key: item.id, schedule: null, last: null, nextDueOn: null, state: 'no_control' });
    for (const schedule of schedules) {
      const last = (done.get(`${item.id}/${schedule.controlCode}`) ?? []).filter((l) => canPerform(schedule.performedBy, l.inspection.performedBy)).sort(newest)[0] ?? null;
      const nextDueOn = last && schedule.periodicityMonths ? addMonths(last.inspection.inspectedOn, schedule.periodicityMonths) : null;
      const state: ControlState = schedule.periodicityMonths === null ? 'periodicity_missing' : !last ? 'never_done' : last.result === 'fail' ? 'failed'
        : nextDueOn! < today ? 'overdue' : nextDueOn! <= addDays(today, schedule.reminderDays) ? 'due_soon' : 'up_to_date';
      rows.push({ ...common, key: `${item.id}/${schedule.id}`, schedule, last, nextDueOn, state });
    }
  }
  return rows.sort((a, b) => CONTROL_STATES.indexOf(a.state) - CONTROL_STATES.indexOf(b.state) || (a.nextDueOn ?? '9').localeCompare(b.nextDueOn ?? '9') || a.item.label.localeCompare(b.item.label, 'fr') || (a.item.internalNumber ?? '').localeCompare(b.item.internalNumber ?? '', 'fr', { numeric: true }));
}
/** Un contrôle interne ne solde pas une échéance réservée à un organisme. */
export const canPerform = (required: ControlSchedule['performedBy'], by: ControlSchedule['performedBy']) => required === by || (required === 'internal') || (required === 'supplier' && by === 'internal');

/* ---- Échéances ---- */
export type DeadlineRule = { type: DeadlineType; ref: string | null; perSite: boolean; legalMonths: number | null; months: number | null };
/** Règles relevées dans docs/MODULES_V1.md, module 5. « legalMonths: null » : aucun délai chiffré dans la loi. */
export const DEADLINE_RULES: DeadlineRule[] = [
  { type: 'ANNUAL_WORKPLACE_SURVEY', ref: 'II.1-6', perSite: true, legalMonths: 12, months: 12 },
  { type: 'SITE_VISIT', ref: 'II.1-6', perSite: true, legalMonths: null, months: null },
  { type: 'SEPP_FIRST_VISIT', ref: 'II.3-54', perSite: false, legalMonths: null, months: null },
  { type: 'SEPP_PERIODIC_VISIT', ref: 'II.3-55', perSite: false, legalMonths: null, months: null },
  { type: 'SIPP_PERIODIC_REPORT', ref: 'II.1-6', perSite: false, legalMonths: null, months: null },
  { type: 'SIPP_ANNUAL_REPORT', ref: 'II.7-24', perSite: false, legalMonths: null, months: null },
  { type: 'PAA_SUBMISSION', ref: 'I.2-10', perSite: false, legalMonths: null, months: null },
  { type: 'PGP_RENEWAL', ref: 'I.2-12', perSite: false, legalMonths: 60, months: 60 },
  { type: 'EVACUATION_DRILL', ref: 'III.3-26', perSite: true, legalMonths: 12, months: 12 },
];
type CompanyFacts = Pick<Company, 'groupCode' | 'employeeCount' | 'seppTariffGroup' | 'seppContractDate' | 'fiscalYearStartMonth' | 'consultationBody'>;
/** Limite légale en mois pour cette entreprise ; null si la loi n'en donne pas ou si une donnée manque. */
export function legalLimit(type: DeadlineType, c: CompanyFacts): number | null {
  const tariff = c.seppTariffGroup;
  if (type === 'SEPP_FIRST_VISIT') return tariff ? (tariff <= 2 ? 12 : 6) : null;
  if (type === 'SEPP_PERIODIC_VISIT') return !c.groupCode ? null : ['A', 'B', 'C+'].includes(c.groupCode) ? 24 : tariff ? (tariff <= 2 ? 36 : 24) : null;
  return DEADLINE_RULES.find((r) => r.type === type)!.legalMonths;
}
export type Missing = 'last_date' | 'sepp_contract' | 'tariff_group' | 'group' | 'employees' | 'date';
export type Deadline = { key: string; type: DeadlineType | 'OTHER'; siteId: string | null; periodKey: string; label: string | null; dueDate: string | null; missing: Missing | null; ref: string | null; reminderDays: number; exceedsLegal: boolean; record: DeadlineRecord | null };
type DeadlineData = { company: CompanyFacts; sites: Pick<Site, 'id'>[]; visits: Visit[]; deadlineSettings: DeadlineSetting[]; legalDeadlines: DeadlineRecord[] };

export function deadlines(d: DeadlineData, today: string): Deadline[] {
  const out: Deadline[] = [];
  const latestVisit = (kinds: Visit['visitKind'][], siteId: string | null) => d.visits.filter((v) => v.status !== 'draft' && kinds.includes(v.visitKind) && (!siteId || v.siteId === siteId)).map((v) => isoDay(new Date(v.visitedAt))).sort().at(-1) ?? null;
  for (const rule of DEADLINE_RULES) for (const siteId of rule.perSite ? d.sites.map((s) => s.id) : [null]) {
    const setting = d.deadlineSettings.find((s) => s.deadlineType === rule.type && s.siteId === siteId) ?? d.deadlineSettings.find((s) => s.deadlineType === rule.type && !s.siteId);
    if (setting && !setting.isEnabled) continue;
    const records = d.legalDeadlines.filter((r) => r.deadlineType === rule.type && r.siteId === siteId);
    // « fait-AAAA-MM-JJ » : date réelle saisie après coup ; sinon la date où la personne a coché « Fait ».
    const lastDone = records.filter((r) => r.status === 'done').map((r) => (r.periodKey.startsWith('fait-') || !r.completedAt ? r.dueDate : isoDay(new Date(r.completedAt)))).sort().at(-1) ?? null;
    const open = records.find((r) => r.status === 'pending') ?? null;
    const months = setting?.periodicityMonths ?? legalLimit(rule.type, d.company);
    const push = (dueDate: string | null, missing: Missing | null, periodKey: string) => {
      if (periodKey !== 'once' && records.some((r) => r.periodKey === periodKey && r.status !== 'pending')) return;
      out.push({ key: `${rule.type}/${siteId ?? ''}/${periodKey}`, type: rule.type, siteId, periodKey, label: null, dueDate: dueDate && addDays(dueDate, -(setting?.leadDays ?? 0)), missing, ref: rule.ref, reminderDays: setting?.reminderDays ?? 30, exceedsLegal: setting?.exceedsLegal ?? false, record: open });
    };
    // Une date fixée à la main prime sur le calcul tant qu'elle est ouverte.
    if (open) { out.push({ key: open.id, type: rule.type, siteId, periodKey: open.periodKey, label: open.label, dueDate: open.dueDate, missing: null, ref: rule.ref, reminderDays: setting?.reminderDays ?? 30, exceedsLegal: setting?.exceedsLegal ?? false, record: open }); continue; }
    const after = (last: string | null, missing: Missing = 'last_date') => (last && months ? push(addMonths(last, months), null, `apres-${last}`) : push(null, missing, 'a-completer'));
    const newest = (...x: (string | null)[]) => x.filter(Boolean).sort().at(-1) ?? null;
    if (rule.type === 'ANNUAL_WORKPLACE_SURVEY') after(newest(latestVisit(['annual_survey'], siteId), lastDone));
    else if (rule.type === 'SITE_VISIT') { if (months) after(newest(latestVisit(['routine', 'annual_survey', 'follow_up', 'workstation'], siteId), lastDone)); }
    else if (rule.type === 'EVACUATION_DRILL' || rule.type === 'PGP_RENEWAL') after(lastDone);
    else if (rule.type === 'SEPP_FIRST_VISIT') {
      if (latestVisit(['sepp_visit'], null) || lastDone) continue;
      if (!d.company.seppContractDate) push(null, 'sepp_contract', 'a-completer'); else if (!months) push(null, 'tariff_group', 'a-completer'); else push(addMonths(d.company.seppContractDate, months), null, 'premiere');
    } else if (rule.type === 'SEPP_PERIODIC_VISIT') {
      const last = newest(latestVisit(['sepp_visit'], null), lastDone);
      if (last) after(last, d.company.groupCode ? 'tariff_group' : 'group');
    } else if (rule.type === 'SIPP_PERIODIC_REPORT') {
      const { groupCode, employeeCount } = d.company;
      if (!groupCode) push(null, 'group', 'a-completer');
      else if (groupCode === 'D') continue; // Point ouvert O5 : rien n'est généré.
      else if (employeeCount === null) push(null, 'employees', 'a-completer');
      else {
        const monthly = groupCode === 'B' || employeeCount >= 50;
        const [y, m] = today.split('-').map(Number) as [number, number];
        const end = monthly ? m : Math.ceil(m / 3) * 3;
        push(addDays(addMonths(`${y}-${String(end).padStart(2, '0')}-01`, 1), -1), null, monthly ? `${y}-${String(m).padStart(2, '0')}` : `${y}-T${end / 3}`);
      }
    } else if (rule.type === 'SIPP_ANNUAL_REPORT') push(null, 'date', 'a-completer');
    else if (rule.type === 'PAA_SUBMISSION') {
      const start = d.company.fiscalYearStartMonth ?? 1, year = Number(today.slice(0, 4));
      for (const y of [year, year + 1, year + 2]) {
        const due = addMonths(`${y}-${String(start).padStart(2, '0')}-01`, -2);
        if (records.some((r) => r.periodKey === String(y) && r.status !== 'pending') || (due < today && daysBetween(due, today) > 62)) continue;
        push(due, null, String(y)); break;
      }
    }
  }
  for (const r of d.legalDeadlines) if (r.deadlineType === 'OTHER' && r.status === 'pending')
    out.push({ key: r.id, type: 'OTHER', siteId: r.siteId, periodKey: r.periodKey, label: r.label, dueDate: r.dueDate, missing: null, ref: r.legalRefCode, reminderDays: 30, exceedsLegal: false, record: r });
  return out.sort((a, b) => (a.dueDate ?? '9').localeCompare(b.dueDate ?? '9'));
}
export type Urgency = 'late' | 'soon' | 'later' | 'missing';
export const urgency = (due: string | null, today: string, reminder = 30): Urgency => (!due ? 'missing' : due < today ? 'late' : due <= addDays(today, reminder) ? 'soon' : 'later');

/** Checklist de l'entreprise si elle existe, sinon celle proposée. */
export const inventoryChecklist = (type: InventoryType, templates: ChecklistTemplate[]) =>
  templates.find((t) => t.usage === 'inventory' && t.inventoryTypeCode === type.code)?.items
  ?? (inventoryDefinition(type.code)?.checklist ?? ['Identification lisible', 'Bon état visible', 'Protections en place', 'Dernier rapport disponible']).map((label, i) => ({ key: `p${i + 1}`, label, codeBooks: type.codeBooks }));
