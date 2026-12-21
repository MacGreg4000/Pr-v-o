import type { Company, EntityName, Mutation, Site, Tables, Teams } from '@preveo/shared';
import { Dexie, type EntityTable } from 'dexie';

export const ENTITIES = ['visits', 'findings', 'visitReports', 'actions', 'inventoryTypes', 'inventoryItems', 'chemicalDetails', 'controlSchedules', 'inspections', 'inspectionLines', 'checklistTemplates', 'deadlineSettings', 'legalDeadlines', 'mediaFiles', 'syncConflicts'] as const satisfies EntityName[];
/** Une modification qui attend le réseau. « refused » : le serveur l'a refusée ; elle reste jusqu'au choix de la personne. */
export type Pending = Mutation & { seq?: number; at: string; refused?: string };
/** Un fichier pris sur l'appareil, gardé ici jusqu'à son envoi confirmé. */
export type LocalFile = { id: string; entityType: string; entityId: string; blob: Blob; caption: string | null; refused?: string };
export type Cache = { sites: Site[]; teams: Teams; company: Company };
type Meta = { key: string; value: unknown };

export type LocalDb = Dexie & { [K in EntityName]: EntityTable<Tables[K], 'id'> } & { outbox: EntityTable<Pending, 'seq'>; files: EntityTable<LocalFile, 'id'>; meta: EntityTable<Meta, 'key'> };

/** Une base par personne et par entreprise : rien ne se mélange sur un appareil partagé. */
export function openDb(userId: string, organizationId: string): LocalDb {
  const db = new Dexie(`preveo-${userId}-${organizationId}`) as LocalDb;
  db.version(1).stores({
    visits: 'id, siteId, status', findings: 'id, visitId', visitReports: 'id, visitId', actions: 'id, findingId, status', inventoryTypes: 'id, code', inventoryItems: 'id, typeId',
    chemicalDetails: 'id, itemId', controlSchedules: 'id, typeId', inspections: 'id, typeId', inspectionLines: 'id, inspectionId', checklistTemplates: 'id', deadlineSettings: 'id', legalDeadlines: 'id',
    mediaFiles: 'id, entityId', syncConflicts: 'id', outbox: '++seq, rowId', files: 'id, entityId', meta: 'key',
  });
  return db;
}
