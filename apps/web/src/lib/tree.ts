import type { OrgUnit, Person, Teams } from '@preveo/shared';

export const childrenOf = (teams: Teams, id: string) => teams.units.filter((u) => u.parentId === id);
/** L'unité et tout ce qu'elle contient. */
export const subtree = (teams: Teams, unit: OrgUnit): OrgUnit[] => [unit, ...childrenOf(teams, unit.id).flatMap((c) => subtree(teams, c))];
/** Personnes suivies par un responsable, à tous les niveaux en dessous. Même règle que managed_users() dans la base. */
export function managedBy(teams: Teams, userId: string): Person[] {
  const ids = new Set(teams.units.filter((u) => u.managerUserId === userId).flatMap((u) => subtree(teams, u)).map((u) => u.id));
  const managers = new Set(teams.units.filter((u) => ids.has(u.id)).map((u) => u.managerUserId));
  return teams.people.filter((p) => p.userId !== userId && ((p.unitId && ids.has(p.unitId)) || managers.has(p.userId)));
}
