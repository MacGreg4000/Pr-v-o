import type { EntityName, MutationResult, SyncPull, Tables, WritableName } from '@preveo/shared';
import Dexie from 'dexie';
import { api, RequestError } from '../lib/api.ts';
import { type Cache, ENTITIES, type LocalDb, type LocalFile, openDb, type Pending } from './db.ts';

export type SyncState = { online: boolean; busy: boolean; pending: number; refused: number; conflicts: number; lastSync: string | null; failed: boolean; durable: boolean | null; installed: boolean };
type Listener = () => void;

/** Champs qui désignent un fichier : il doit être envoyé avant la ligne qui le cite. */
const FILE_FIELDS = ['pdfMediaId', 'signatureMediaId', 'proofMediaId', 'reportMediaId', 'sdsMediaId'];
const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

/**
 * Écriture locale d'abord, puis envoi dans l'ordre. Le curseur est sync_version, jamais une date.
 * Une modification refusée ou en conflit n'est jamais effacée sans le choix de la personne.
 */
export class SyncEngine {
  db: LocalDb;
  state: SyncState = { online: navigator.onLine, busy: false, pending: 0, refused: 0, conflicts: 0, lastSync: null, failed: false, durable: null, installed: isInstalled() };
  private listeners = new Set<Listener>();
  private timer: number | undefined;
  private delay = 3000;
  private running: Promise<void> | null = null;
  private again = false;
  private stopped = false;
  private client = '';

  constructor(userId: string, organizationId: string) {
    this.db = openDb(userId, organizationId);
    addEventListener('online', this.onOnline);
    addEventListener('offline', this.onOffline);
    document.addEventListener('visibilitychange', this.onVisible);
    void this.init();
  }
  private onOnline = () => { this.set({ online: true }); void this.run(); };
  private onOffline = () => this.set({ online: false });
  private onVisible = () => { if (document.visibilityState === 'visible') void this.run(); };

  private async init() {
    const id = await this.meta<string>('clientId');
    this.client = id ?? crypto.randomUUID();
    if (!id) await this.db.meta.put({ key: 'clientId', value: this.client });
    this.set({ lastSync: await this.meta<string>('lastSync') ?? null });
    // Stockage garanti : sans lui, le navigateur peut effacer les données locales.
    const durable = navigator.storage?.persist ? await navigator.storage.persisted() || await navigator.storage.persist().catch(() => false) : false;
    this.set({ durable });
    await this.count();
    void this.run();
  }
  subscribe(fn: Listener) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private set(p: Partial<SyncState>) { this.state = { ...this.state, ...p }; for (const l of this.listeners) l(); }
  async meta<T>(key: string) { return (await this.db.meta.get(key))?.value as T | undefined; }
  async cache<K extends keyof Cache>(key: K) { return this.meta<Cache[K]>(key); }
  async remember<K extends keyof Cache>(key: K, value: Cache[K]) { await this.db.meta.put({ key, value }); }

  private async count() {
    const all = await this.db.outbox.toArray();
    const files = await this.db.files.toArray();
    this.set({ pending: all.length + files.length, refused: all.filter((p) => p.refused).length + files.filter((f) => f.refused).length, conflicts: await this.db.syncConflicts.filter((c) => !c.resolvedAt && !c.deletedAt).count() });
  }

  /** Écrit sur l'appareil et met la modification en file, dans la même transaction. */
  /** « local » : champs calculés par le serveur, montrés tout de suite mais jamais envoyés. */
  async write<K extends WritableName>(entity: K, rowId: string, changes: Partial<Tables[K]>, op: 'write' | 'delete' = 'write', local: Partial<Tables[K]> = {}) {
    const table = this.db[entity] as unknown as LocalDb['visits'];
    await this.db.transaction('rw', [table, this.db.outbox], async () => {
      const before = await table.get(rowId);
      const now = new Date().toISOString();
      if (op === 'delete') await table.update(rowId, { deletedAt: now });
      else if (before) await table.update(rowId, { ...local, ...changes, updatedAt: now } as never);
      else await table.put({ ...local, ...changes, id: rowId, revision: 1, syncVersion: 0, createdAt: now, updatedAt: now, deletedAt: null } as never);
      const queued = await this.db.outbox.where('rowId').equals(rowId).toArray();
      // Base = dernière révision reçue du serveur ; une ligne pas encore envoyée n'en a pas.
      const base = before && before.syncVersion > 0 ? before.revision : queued.length ? 1 : null;
      await this.db.outbox.add({ id: crypto.randomUUID(), entity, rowId, base, op, changes: changes as Record<string, unknown>, at: now });
    });
    await this.count();
    this.soon();
  }
  async addFile(file: LocalFile, row: Pick<Tables['mediaFiles'], 'entityType' | 'mimeType'>) {
    const now = new Date().toISOString();
    await this.db.transaction('rw', [this.db.files, this.db.mediaFiles], async () => {
      await this.db.files.put(file);
      await this.db.mediaFiles.put({ id: file.id, entityId: file.entityId, entityType: row.entityType, mimeType: row.mimeType, caption: file.caption, sizeBytes: file.blob.size, uploadStatus: 'pending', revision: 0, syncVersion: 0, createdAt: now, updatedAt: now, deletedAt: null });
    });
    await this.count();
    this.soon();
  }
  /** Abandonne une modification refusée : la version du serveur revient à la prochaine synchro. */
  async discard(seq: number) {
    const p = await this.db.outbox.get(seq);
    if (!p) return;
    await this.db.outbox.delete(seq);
    if (p.base === null && !(await this.db.outbox.where('rowId').equals(p.rowId).count())) await (this.db[p.entity] as unknown as LocalDb['visits']).delete(p.rowId);
    await this.db.meta.put({ key: 'accessKey', value: '' });
    await this.count(); void this.run();
  }
  async discardFile(id: string) { await this.db.files.delete(id); await this.db.mediaFiles.delete(id); await this.count(); }
  async resolve(conflictId: string, apply: boolean) {
    await api('POST', `/sync/conflicts/${conflictId}`, { apply });
    await this.db.syncConflicts.update(conflictId, { resolvedAt: new Date().toISOString() });
    await this.count(); await this.run();
  }

  soon(ms = 3000) { clearTimeout(this.timer); this.timer = window.setTimeout(() => void this.run(), ms); }
  /** Une seule synchro à la fois ; une demande pendant l'envoi en relance une à la fin. */
  run(): Promise<void> {
    if (this.stopped) return Promise.resolve();
    if (this.running) { this.again = true; return this.running; }
    this.running = (async () => {
      this.set({ busy: true });
      try {
        do { this.again = false; await this.push(); await this.pull(); } while (this.again);
        this.delay = 3000;
        const now = new Date().toISOString();
        await this.db.meta.put({ key: 'lastSync', value: now });
        this.set({ failed: false, lastSync: now, online: true });
        this.soon(60_000);
      } catch (e) {
        const offline = e instanceof RequestError && e.code === 'network';
        this.set({ failed: !offline, online: !offline && navigator.onLine });
        this.delay = Math.min(this.delay * 2, 120_000);
        this.soon(this.delay);
      } finally { this.running = null; this.set({ busy: false }); await this.count(); }
    })();
    return this.running;
  }

  private async push() {
    for (;;) {
      const queue = (await this.db.outbox.orderBy('seq').toArray()).filter((p) => !p.refused);
      if (!queue.length) break;
      // Le lot s'arrête avant une ligne qui cite un fichier pas encore envoyé.
      const batch: Pending[] = [];
      for (const p of queue) {
        const files = FILE_FIELDS.map((f) => p.changes[f]).filter((v): v is string => typeof v === 'string');
        const waiting = (await this.db.files.bulkGet(files)).filter((f): f is LocalFile => Boolean(f));
        if (waiting.length) { if (batch.length) break; for (const f of waiting) await this.upload(f); }
        // Une visite clôturée n'accepte plus de photo : celles des constats partent avant la clôture, après la création des constats.
        if (p.entity === 'visits' && p.changes.status && p.changes.status !== 'draft') {
          const photos = await this.db.files.filter((f) => f.entityType === 'finding' && !f.refused).toArray();
          if (photos.length) { if (batch.length) break; for (const f of photos) await this.upload(f); }
        }
        batch.push(p);
        if (batch.length === 100 || waiting.length) break;
      }
      const { results } = await api<{ results: MutationResult[] }>('POST', '/sync', { clientId: this.client, mutations: batch.map(({ id, entity, rowId, base, op, changes }) => ({ id, entity, rowId, base, op, changes })) });
      await this.db.transaction('rw', this.db.outbox, async () => {
        for (const [i, r] of results.entries()) {
          const p = batch[i]!;
          if (r.status === 'rejected') await this.db.outbox.update(p.seq!, { refused: r.code ?? 'internal' });
          else await this.db.outbox.delete(p.seq!);
        }
      });
    }
    for (const f of await this.db.files.toArray()) if (!f.refused) await this.upload(f);
  }
  private async upload(f: LocalFile) {
    const q = new URLSearchParams({ entityType: f.entityType, entityId: f.entityId, ...(f.caption ? { caption: f.caption } : {}) });
    try { await api('PUT', `/media/${f.id}?${q}`, f.blob); }
    catch (e) {
      if (!(e instanceof RequestError) || e.code === 'network' || e.code === 'internal' || e.code === 'unauthenticated') throw e;
      // Parent pas encore reçu par le serveur : il partira avec la file, le fichier suivra.
      if (e.code === 'missing_link' && await this.db.outbox.count()) return;
      await this.db.files.update(f.id, { refused: e.code }); return;
    }
    await this.db.files.delete(f.id);
  }

  private async pull() {
    {
      const since = await this.meta<number>('cursor') ?? 0;
      const key = await this.meta<string>('accessKey') ?? '';
      const r = await api<SyncPull>('GET', `/sync?since=${since}&key=${encodeURIComponent(key)}`);
      await this.db.transaction('rw', [...ENTITIES.map((e) => this.db[e]), this.db.outbox, this.db.meta], async () => {
        const pending = new Map<string, Pending[]>();
        for (const p of await this.db.outbox.toArray()) pending.set(p.rowId, [...(pending.get(p.rowId) ?? []), p]);
        for (const entity of ENTITIES) {
          const table = this.db[entity] as unknown as LocalDb['visits'];
          // Rechargement complet (droits changés) : on enlève ce qui n'est plus visible, sauf ce qui attend l'envoi.
          if (r.full) { const keep = new Set((r.rows[entity] ?? []).map((x) => x.id)); const gone = (await table.toCollection().primaryKeys()).filter((id) => !keep.has(id) && !pending.has(id)); await table.bulkDelete(gone); }
          for (const row of (r.rows[entity] ?? []) as Tables[EntityName][]) {
            if (row.deletedAt && !pending.has(row.id)) { await table.delete(row.id); continue; }
            // Ce que l'appareil n'a pas encore envoyé reste affiché par-dessus la version du serveur.
            const mine = Object.assign({}, ...(pending.get(row.id) ?? []).map((p) => p.changes));
            await table.put({ ...row, ...mine } as never);
          }
        }
        await this.db.meta.bulkPut([{ key: 'cursor', value: r.cursor }, { key: 'accessKey', value: r.accessKey }]);
      });
    }
    await this.refreshCache();
  }
  /** Sites, personnes et entreprise : gardés pour travailler sans réseau. */
  async refreshCache() {
    const [sites, teams, company] = await Promise.all([api<Cache['sites']>('GET', '/sites'), api<Cache['teams']>('GET', '/teams'), api<Cache['company']>('GET', '/company')]);
    await this.db.meta.bulkPut([{ key: 'sites', value: sites }, { key: 'teams', value: teams }, { key: 'company', value: company }]);
    for (const l of this.listeners) l();
  }
  async waiting() { return (await this.db.outbox.count()) + (await this.db.files.count()); }
  stop() {
    this.stopped = true; clearTimeout(this.timer);
    removeEventListener('online', this.onOnline); removeEventListener('offline', this.onOffline); document.removeEventListener('visibilitychange', this.onVisible);
    this.db.close();
  }
  /** Efface l'appareil : appelé seulement quand rien n'attend, ou après le choix explicite de la personne. */
  async erase() { this.stop(); await Dexie.delete(this.db.name); }
}
