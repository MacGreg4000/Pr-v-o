import type { Role, Site } from '@preveo/shared';
import { useCached } from '../data/store.tsx';
import { useReady } from './session.tsx';

export const isEditor = (r: Role) => r === 'admin' || r === 'editor';
/** Sites ouverts à la personne, gardés sur l'appareil pour travailler sans réseau. */
export function useSites() {
  const sites = useCached('sites');
  return { sites: sites ?? [], loaded: Boolean(sites), name: (id: string | null | undefined) => sites?.find((s) => s.id === id)?.name, byId: (id: string | null | undefined): Site | undefined => sites?.find((s) => s.id === id) };
}
export function usePeople() {
  const teams = useCached('teams');
  const { me } = useReady();
  const people = teams?.people ?? [];
  return { people, teams, name: (id: string | null | undefined) => (id === me.user.id ? me.user.fullName : people.find((p) => p.userId === id)?.fullName) };
}
