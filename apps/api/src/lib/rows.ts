import { randomUUID } from 'node:crypto';
import type { EntityName, Tables } from '@preveo/shared';
import { type SQL, sql } from 'drizzle-orm';
import type { Tx } from '../db/client.ts';
import type { OrgContext } from './context.ts';

/* Les tables synchronisées passent par un seul chemin. Les noms viennent toujours d'une liste fixe, jamais d'une requête. */
export const snake = (s: string) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const camel = (s: string) => s.replace(/_([a-z0-9])/g, (_, c: string) => c.toUpperCase());
export const TABLES = {
  visits: 'visits', findings: 'findings', visitReports: 'visit_reports', actions: 'actions', inventoryTypes: 'inventory_types', inventoryItems: 'inventory_items', chemicalDetails: 'chemical_details',
  controlSchedules: 'control_schedules', inspections: 'inspections', inspectionLines: 'inspection_lines', checklistTemplates: 'checklist_templates', deadlineSettings: 'deadline_settings', legalDeadlines: 'legal_deadlines', mediaFiles: 'media_files', syncConflicts: 'sync_conflicts',
} as const satisfies Record<EntityName, string>;

const toRow = (j: Record<string, unknown>) => Object.fromEntries(Object.entries(j).map(([k, v]) => [camel(k), v]));
/** Champs internes : ils ne quittent jamais le serveur. */
const HIDDEN = sql`- 'organization_id' - 'company_id' - 'storage_key' - 'sha256' - 'last_reminder_at'`;

export async function selectRows<K extends EntityName>(tx: Tx, entity: K, where: SQL, tail: SQL = sql``): Promise<Tables[K][]> {
  const rows = await tx.execute<{ j: Record<string, unknown> }>(sql`select to_jsonb(t) ${HIDDEN} as j from ${sql.identifier(TABLES[entity])} t where ${where} ${tail}`);
  return rows.map((r) => toRow(r.j) as Tables[K]);
}
const json = (values: Record<string, unknown>) => sql`${JSON.stringify(Object.fromEntries(Object.entries(values).map(([k, v]) => [snake(k), v])))}::text::jsonb`;
const columns = (values: Record<string, unknown>) => sql.join(Object.keys(values).map((k) => sql.identifier(snake(k))), sql`, `);

export async function insertRow(tx: Tx, c: Pick<OrgContext, 'organizationId' | 'companyId'>, entity: EntityName | 'proposals' | 'importRows' | 'importBatches', values: Record<string, unknown>) {
  const table = sql.identifier(entity in TABLES ? TABLES[entity as EntityName] : snake(entity));
  const all = { id: randomUUID(), ...values, organizationId: c.organizationId, companyId: c.companyId };
  await tx.execute(sql`insert into ${table} (${columns(all)}) select ${columns(all)} from jsonb_populate_record(null::${table}, ${json(all)})`);
  return all.id as string;
}
export async function updateRow(tx: Tx, c: Pick<OrgContext, 'companyId'>, entity: EntityName, id: string, values: Record<string, unknown>) {
  if (!Object.keys(values).length) return;
  const table = sql.identifier(TABLES[entity]);
  await tx.execute(sql`update ${table} set (${columns(values)}) = row(${sql.join(Object.keys(values).map((k) => sql`n.${sql.identifier(snake(k))}`), sql`, `)}) from jsonb_populate_record(null::${table}, ${json(values)}) n where ${table}.id = ${id} and ${table}.company_id = ${c.companyId}`);
}
