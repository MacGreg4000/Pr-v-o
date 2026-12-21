import { expect, test } from 'vitest';
import { addMonths, controlRows, deadlines, legalLimit, resolveLegalRef, DEADLINE_RULES, INVENTORY_CATALOG } from '../src/index.ts';

const company = { groupCode: 'C-', employeeCount: 60, seppTariffGroup: 2, seppContractDate: '2026-03-15', fiscalYearStartMonth: 1, consultationBody: 'direct' } as never;
const empty = { sites: [{ id: 's' }], visits: [], deadlineSettings: [], legalDeadlines: [] };
const find = (d: object, type: string, today = '2026-12-21') => deadlines({ company, ...empty, ...d } as never, today).filter((x) => x.type === type);

test('fin de mois', () => { expect(addMonths('2027-01-31', 1)).toBe('2027-02-28'); expect(addMonths('2026-12-15', 3)).toBe('2027-03-15'); expect(addMonths('2027-01-01', -2)).toBe('2026-11-01'); });
test('chaque article cité par une règle ouvre une source connue', () => {
  for (const ref of [...DEADLINE_RULES.map((r) => r.ref), ...INVENTORY_CATALOG.flatMap((d) => d.controls.map((c) => c.ref))]) if (ref) expect(resolveLegalRef(ref), ref).toBeTruthy();
});
test('sans date connue : la donnée est demandée, aucune date inventée', () => {
  expect(find({}, 'ANNUAL_WORKPLACE_SURVEY')).toMatchObject([{ dueDate: null, missing: 'last_date' }]);
  expect(find({}, 'SITE_VISIT')).toEqual([]);
  expect(find({ company: { ...(company as object), groupCode: null } }, 'SIPP_PERIODIC_REPORT')).toMatchObject([{ dueDate: null, missing: 'group' }]);
  expect(find({ company: { ...(company as object), groupCode: 'D' } }, 'SIPP_PERIODIC_REPORT')).toEqual([]);
});
test('dates calculées', () => {
  expect(find({}, 'SEPP_FIRST_VISIT')[0]!.dueDate).toBe('2027-03-15');
  expect(find({}, 'SIPP_PERIODIC_REPORT')[0]!.dueDate).toBe('2026-12-31');
  expect(find({}, 'PAA_SUBMISSION')[0]!.dueDate).toBe('2026-11-01');
  expect(find({}, 'PAA_SUBMISSION', '2027-06-01')[0]!.dueDate).toBe('2027-11-01');
  const visits = [{ siteId: 's', visitKind: 'annual_survey', status: 'completed', visitedAt: '2026-03-10T09:00:00Z' }];
  expect(find({ visits }, 'ANNUAL_WORKPLACE_SURVEY')).toMatchObject([{ dueDate: '2027-03-10' }]);
  expect(find({ deadlineSettings: [{ deadlineType: 'EVACUATION_DRILL', siteId: null, isEnabled: false }] }, 'EVACUATION_DRILL')).toEqual([]);
});
test('visite du SEPP : 24 mois en A, B et C+ ; 36 ou 24 en C- et D selon le tarif', () => {
  const c = (groupCode: string, seppTariffGroup: number | null) => legalLimit('SEPP_PERIODIC_VISIT', { ...(company as object), groupCode, seppTariffGroup } as never);
  expect([c('A', null), c('C+', 1), c('C-', 2), c('D', 3), c('D', null)]).toEqual([24, 24, 36, 24, null]);
});
test("contrôle : dernier résultat, et un contrôle interne ne solde pas celui d'un SECT", () => {
  const item = { id: 'i', typeId: 't', status: 'in_service', label: 'Palan', codeBooks: null }, type = { id: 't', isEnabled: true, codeBooks: ['IV'] };
  const schedule = { id: 'c', typeId: 't', itemId: null, controlCode: 'X', performedBy: 'sect', periodicityMonths: 3, reminderDays: 30, isActive: true };
  const inspection = (id: string, inspectedOn: string, performedBy: string) => ({ id, inspectedOn, performedBy, controlCode: 'X', status: 'issued', supersedesId: null, issuedAt: null });
  const state = (list: ReturnType<typeof inspection>[], result = 'pass') => controlRows({ inventoryItems: [item], inventoryTypes: [type], controlSchedules: [schedule], inspections: list, inspectionLines: list.map((x) => ({ inspectionId: x.id, itemId: 'i', result })) } as never, '2026-12-21')[0]!;
  expect(state([]).state).toBe('never_done');
  expect(state([inspection('1', '2026-12-01', 'internal')]).state).toBe('never_done');
  expect(state([inspection('1', '2026-12-01', 'sect')])).toMatchObject({ state: 'up_to_date', nextDueOn: '2027-03-01' });
  expect(state([inspection('1', '2026-10-01', 'sect'), inspection('2', '2026-12-10', 'internal')]).state).toBe('due_soon');
  expect(state([inspection('1', '2026-08-01', 'sect')]).state).toBe('overdue');
  expect(state([inspection('1', '2026-12-01', 'sect')], 'fail').state).toBe('failed');
});
test('fait après coup : compté depuis la date réelle ; déjà fait pour cette période : pas de doublon', () => {
  const done = (periodKey: string, dueDate: string, completedAt: string) => ({ id: periodKey, deadlineType: 'EVACUATION_DRILL', siteId: 's', periodKey, dueDate, status: 'done', completedAt });
  expect(find({ legalDeadlines: [done('fait-2026-05-02', '2026-05-02', '2026-12-21T08:00:00Z')] }, 'EVACUATION_DRILL')).toMatchObject([{ dueDate: '2027-05-02' }]);
  expect(find({ legalDeadlines: [done('apres-2025-01-10', '2026-01-10', '2026-02-01T08:00:00Z')] }, 'EVACUATION_DRILL')).toMatchObject([{ dueDate: '2027-02-01' }]);
});
