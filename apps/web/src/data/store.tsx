import type { Cache } from './db.ts';
import type { EntityName, Tables, WritableName } from '@preveo/shared';
import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, type ReactNode, useContext, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useReady } from '../lib/session.tsx';
import { SyncEngine } from './sync.ts';

const Context = createContext<SyncEngine | null>(null);
export const useEngine = () => useContext(Context)!;

export function DataProvider({ children }: { children: ReactNode }) {
  const { me } = useReady();
  const engine = useMemo(() => new SyncEngine(me.user.id, me.organizationId), [me.user.id, me.organizationId]);
  useEffect(() => () => engine.stop(), [engine]);
  return <Context value={engine}>{children}</Context>;
}
export const useSyncState = () => { const e = useEngine(); return useSyncExternalStore((fn) => e.subscribe(fn), () => e.state); };

/** Lignes non supprimées d'une table locale ; se met à jour toute seule. */
export function useRows<K extends EntityName>(entity: K, deps: unknown[] = []): Tables[K][] | undefined {
  const { db } = useEngine();
  return useLiveQuery(async () => ((await (db[entity] as unknown as { toArray(): Promise<Tables[K][]> }).toArray()).filter((r) => !r.deletedAt)), [db, entity, ...deps]);
}
export function useRow<K extends EntityName>(entity: K, id: string | undefined): Tables[K] | null | undefined {
  const { db } = useEngine();
  return useLiveQuery(async () => (id ? ((await (db[entity] as unknown as { get(id: string): Promise<Tables[K] | undefined> }).get(id)) ?? null) : null), [db, entity, id]);
}
/** Sites, personnes et entreprise, depuis le serveur ou, sans réseau, depuis l'appareil. */
export function useCached<K extends keyof Cache>(key: K): Cache[K] | undefined {
  const e = useEngine();
  const [value, set] = useState<Cache[K]>();
  useEffect(() => { const load = () => void e.cache(key).then((v) => v && set(v)); load(); return e.subscribe(load); }, [e, key]);
  return value;
}
export const useWrite = () => {
  const e = useEngine();
  return useMemo(() => ({
    create: async <K extends WritableName>(entity: K, values: Partial<Tables[K]>, local: Partial<Tables[K]> = {}) => { const id = crypto.randomUUID(); await e.write(entity, id, values, 'write', local); return id; },
    update: <K extends WritableName>(entity: K, id: string, changes: Partial<Tables[K]>, local: Partial<Tables[K]> = {}) => e.write(entity, id, changes, 'write', local),
    remove: (entity: WritableName, id: string) => e.write(entity, id, {}, 'delete'),
  }), [e]);
};

/** Adresse d'affichage d'un fichier : copie locale si elle n'est pas encore envoyée. */
export function useFileUrl(id: string | null | undefined) {
  const { db } = useEngine();
  const local = useLiveQuery(async () => (id ? (await db.files.get(id))?.blob ?? null : null), [db, id]);
  const [url, setUrl] = useState<string | null>(null);
  const { me } = useReady();
  useEffect(() => {
    if (!id || local === undefined) { setUrl(null); return; }
    if (!local) { setUrl(`/api/media/${id}?organization=${me.organizationId}`); return; }
    const u = URL.createObjectURL(local); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [id, local, me.organizationId]);
  return url;
}
/** Contenu d'un fichier, pour l'insérer dans un PDF. */
export async function fileData(e: SyncEngine, id: string, organizationId: string): Promise<Blob | null> {
  const local = await e.db.files.get(id);
  if (local) return local.blob;
  try { const r = await fetch(`/api/media/${id}?organization=${organizationId}`, { credentials: 'same-origin' }); return r.ok ? await r.blob() : null; } catch { return null; }
}
