import { type Action, type ControlRow, type Deadline, type Finding, type Inspection, type InspectionLine, type InventoryItem, type InventoryType, isoDay, type Site, type Teams, urgency, type Visit } from '@preveo/shared';
import type { IconName } from '@preveo/ui';
import type { TFunction } from 'i18next';
import { shortDate } from './format.ts';

/*
 * Carte de l'entreprise : chaque fiche devient une bulle, reliée à celles qu'elle cite.
 * Rien n'est saisi ici. Tout vient des fiches de l'appareil, donc des seuls sites ouverts à la personne.
 */
export type MapState = 'late' | 'soon' | '';
export type Share = Record<'late' | 'soon' | 'ok', number>;
export type MapNode = { id: string; title: string; sub: string; icon: IconName; state: MapState; kids: string[]; /** Fiches réunies par la bulle, par état. */ share?: Share; /** Page de la fiche dans l'app. */ to?: string };
export type MapData = {
  day: string; companyName: string; sites: Site[]; teams: Teams | undefined; visits: Visit[]; findings: Finding[]; actions: Action[];
  types: InventoryType[]; items: InventoryItem[]; inspections: Inspection[]; lines: InspectionLine[]; controls: ControlRow[]; deadlines: Deadline[];
};
/** Points de départ : par domaine et par site. */
export const START = 'domaines', BY_SITE = 'sites-tous';

const RANK: Record<MapState, number> = { late: 0, soon: 1, '': 2 };
const CONTROL: Record<ControlRow['state'], MapState> = { overdue: 'late', failed: 'late', never_done: 'soon', due_soon: 'soon', periodicity_missing: 'soon', up_to_date: '', no_control: '' };
const DUE: Record<ReturnType<typeof urgency>, MapState> = { late: 'late', soon: 'soon', missing: 'soon', later: '' };

function groupBy<T>(rows: T[], key: (r: T) => string | null | undefined) {
  const out = new Map<string, T[]>();
  for (const r of rows) { const k = key(r) ?? ''; const list = out.get(k); if (list) list.push(r); else out.set(k, [r]); }
  return (k: string | null | undefined) => out.get(k ?? '') ?? [];
}

export function buildMap(d: MapData, t: TFunction): Map<string, MapNode> {
  const map = new Map<string, MapNode>();
  const add = (n: MapNode) => { map.set(n.id, n); return n.id; };
  const state = (id: string) => map.get(id)?.state ?? '';
  const worst = (ids: string[]) => ids.map(state).sort((a, b) => RANK[a] - RANK[b])[0] ?? '';
  /** Le plus urgent d'abord ; à urgence égale, l'ordre reçu. */
  const sorted = (ids: string[]) => [...ids].sort((a, b) => RANK[state(a)] - RANK[state(b)]);
  const tally = (ids: string[], total: string) => {
    const late = ids.filter((i) => state(i) === 'late').length, soon = ids.filter((i) => state(i) === 'soon').length;
    return late ? t('map.late', { count: late, total: ids.length }) : soon ? t('map.soon', { count: soon, total: ids.length }) : total;
  };
  const shareOf = (ids: string[]): Share => ({ late: ids.filter((i) => state(i) === 'late').length, soon: ids.filter((i) => state(i) === 'soon').length, ok: ids.filter((i) => !state(i)).length });
  /** Somme de plusieurs bulles : chaque fiche n'y compte qu'une fois tant que les bulles ne se recoupent pas. */
  const sum = (ids: string[]) => ids.reduce<Share>((n, i) => { const s = map.get(i)?.share; return s ? { late: n.late + s.late, soon: n.soon + s.soon, ok: n.ok + s.ok } : n; }, { late: 0, soon: 0, ok: 0 });
  const group = (id: string, title: string, icon: IconName, ids: string[], total: string, to?: string, back: string[] = []) => add({ id, title, icon, sub: tally(ids, total), state: worst(ids), share: shareOf(ids), kids: [...sorted(ids), ...back], ...(to ? { to } : {}) });

  const site = (id: string | null) => `site:${id ?? ''}`, siteName = new Map(d.sites.map((s) => [s.id, s.name]));
  const person = (id: string | null) => `personne:${id ?? ''}`, people = new Map((d.teams?.people ?? []).map((p) => [p.userId, p.fullName]));
  const visitsAll = [...d.visits].sort((a, b) => b.visitedAt.localeCompare(a.visitedAt));
  const isOpen = (a: Action) => a.status === 'open' || a.status === 'in_progress';
  const actionsAll = [...d.actions].sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')), openActions = actionsAll.filter(isOpen);
  const visitOf = new Map(d.findings.map((f) => [f.id, f.visitId]));
  const byFinding = groupBy(actionsAll.filter((a) => a.findingId), (a) => a.findingId), byItem = groupBy(actionsAll.filter((a) => a.inventoryItemId), (a) => a.inventoryItemId);
  const findingsOf = groupBy(d.findings, (f) => f.visitId), controlsOf = groupBy(d.controls, (c) => c.item.id);
  const inspectionById = new Map(d.inspections.map((i) => [i.id, i])), toursOf = groupBy(d.lines.filter((l) => inspectionById.has(l.inspectionId)), (l) => l.itemId), linesOf = groupBy(d.lines, (l) => l.inspectionId);

  for (const a of actionsAll) add({
    id: `action:${a.id}`, icon: 'action', title: a.title, to: `/actions?fiche=${a.id}`, state: isOpen(a) ? DUE[urgency(a.dueDate, d.day)] : '',
    sub: [isOpen(a) ? (a.dueDate ? (a.dueDate < d.day ? t('map.lateSince', { date: shortDate(a.dueDate) }) : `${t('deadlines.dueOn')} ${shortDate(a.dueDate)}`) : t('actions.noDate')) : t(`actions.status.${a.status}`), people.get(a.assigneeUserId ?? '') ?? a.assigneeName].filter(Boolean).join(' · '),
    kids: [`constat:${a.findingId}`, `visite:${visitOf.get(a.findingId ?? '')}`, `element:${a.inventoryItemId}`, person(a.assigneeUserId), ...(a.siteId ? [site(a.siteId)] : [])],
  });
  for (const f of d.findings) {
    const actions = byFinding(f.id).map((a) => `action:${a.id}`), closed = f.status === 'resolved' || f.status === 'dismissed';
    add({
      id: `constat:${f.id}`, icon: 'alert', title: f.title, to: `/visites/${f.visitId}`, state: closed ? '' : actions.length ? worst(actions) : 'soon',
      sub: [t('map.finding'), closed ? t('map.closed') : actions.length ? t(`severity.${f.severity}`) : t('map.noAction')].join(' · '), kids: [`visite:${f.visitId}`, ...actions, `constat:${f.carriedFromId}`],
    });
  }
  for (const v of visitsAll) {
    const found = findingsOf(v.id).map((f) => `constat:${f.id}`);
    add({
      id: `visite:${v.id}`, icon: 'visit', title: t('map.visitOn', { date: shortDate(v.visitedAt) }), to: `/visites/${v.id}`, state: v.status === 'draft' ? 'soon' : '',
      sub: [t(`visits.status.${v.status}`), t('visits.findings', { count: found.length }), siteName.get(v.siteId)].filter(Boolean).join(' · '),
      kids: [site(v.siteId), ...sorted(found), person(v.inspectorUserId), `visite:${v.previousVisitId}`],
    });
  }
  const live = d.items.filter((i) => i.status !== 'retired');
  for (const i of live) {
    const controls = controlsOf(i.id), first = controls[0];
    const tours = [...new Set(toursOf(i.id).map((l) => l.inspectionId))].sort((a, b) => inspectionById.get(b)!.inspectedOn.localeCompare(inspectionById.get(a)!.inspectedOn));
    add({
      id: `element:${i.id}`, icon: 'inventory', title: [i.internalNumber, i.label].filter(Boolean).join(' · '), to: `/inventaires/${i.typeId}`,
      state: controls.map((c) => CONTROL[c.state]).sort((a, b) => RANK[a] - RANK[b])[0] ?? '',
      sub: [i.status === 'in_service' ? first && t(`inventory.states.${first.state}`) : t(`inventory.status.${i.status}`), first?.nextDueOn && shortDate(first.nextDueOn), i.location].filter(Boolean).join(' · '),
      kids: [...(i.siteId ? [site(i.siteId)] : []), `type:${i.typeId}`, ...sorted(byItem(i.id).map((a) => `action:${a.id}`)), ...tours.slice(0, 5).map((x) => `tournee:${x}`)],
    });
  }
  const typeName = new Map(d.types.map((x) => [x.id, x.label]));
  for (const i of d.inspections) add({
    id: `tournee:${i.id}`, icon: 'check', title: t('map.tourOn', { date: shortDate(i.inspectedOn) }), to: i.status === 'draft' ? `/tournees/${i.id}` : `/inventaires/${i.typeId}`, state: i.status === 'draft' ? 'soon' : '',
    sub: [typeName.get(i.typeId), t(`visits.status.${i.status === 'draft' ? 'draft' : 'completed'}`)].filter(Boolean).join(' · '), kids: [`type:${i.typeId}`, ...(i.siteId ? [site(i.siteId)] : []), ...linesOf(i.id).map((l) => `element:${l.itemId}`)],
  });
  const itemsOf = groupBy(live, (i) => i.typeId), enabled = d.types.filter((x) => x.isEnabled), count = (ids: string[]) => t('inventory.items', { count: ids.length });
  for (const type of enabled) {
    const ids = itemsOf(type.id).map((i) => `element:${i.id}`);
    group(`type:${type.id}`, type.label, 'inventory', ids, count(ids), `/inventaires/${type.id}`);
  }
  for (const x of d.deadlines) add({
    id: `echeance:${x.key}`, icon: 'calendar', title: x.label ?? t(`deadlines.types.${x.type}`), to: '/echeances', state: DUE[urgency(x.dueDate, d.day, x.reminderDays)],
    sub: [siteName.get(x.siteId ?? ''), x.dueDate ? `${t('deadlines.dueOn')} ${shortDate(x.dueDate)}` : t(`deadlines.missing.${x.missing ?? 'date'}`)].filter(Boolean).join(' · '), kids: [x.siteId ? site(x.siteId) : START],
  });

  // La direction d'abord, puis par nom.
  const units = [...(d.teams?.units ?? [])].sort((a, b) => Number(Boolean(a.parentId)) - Number(Boolean(b.parentId)) || a.name.localeCompare(b.name, 'fr')), managed = groupBy(units, (u) => u.managerUserId), unit = (id: string | null) => `equipe:${id ?? ''}`;
  for (const u of units) {
    const members = [...new Set([u.managerUserId, ...(d.teams?.people ?? []).filter((p) => p.unitId === u.id).map((p) => p.userId)])].filter((x) => x !== null);
    add({ id: unit(u.id), icon: 'teams', title: u.name, to: '/equipes', state: '', sub: t('map.people', { count: members.length }), kids: [...members.map(person), ...units.filter((c) => c.parentId === u.id).map((c) => unit(c.id)), unit(u.parentId)] });
  }
  const actionsOf = groupBy(openActions.filter((a) => a.assigneeUserId), (a) => a.assigneeUserId), visitsBy = groupBy(visitsAll, (v) => v.inspectorUserId);
  // Une personne reste neutre : la carte montre des liens, pas une évaluation de chacun (question O12).
  for (const p of d.teams?.people ?? []) add({
    id: person(p.userId), icon: 'account', title: p.fullName, to: '/equipes', state: '', sub: p.jobTitle ?? units.find((u) => u.id === p.unitId)?.name ?? '',
    kids: [...(p.unitId ? [unit(p.unitId)] : []), ...managed(p.userId).map((u) => unit(u.id)), ...actionsOf(p.userId).map((a) => `action:${a.id}`), ...visitsBy(p.userId).slice(0, 5).map((v) => `visite:${v.id}`)],
  });

  const visitsAt = groupBy(visitsAll, (v) => v.siteId), actionsAt = groupBy(openActions, (a) => a.siteId), itemsAt = groupBy(live, (i) => i.siteId), dueAt = groupBy(d.deadlines, (x) => x.siteId);
  /** Un site se lit par domaine : il reste lisible avec des centaines de fiches. « null » réunit ce qui n'est lié à aucun site. */
  const siteNode = (id: string | null, title: string, sub: string, icon: IconName) => {
    const back = id ? [site(id)] : [BY_SITE], kids: string[] = [], key = id ?? 'aucun';
    const visits = visitsAt(id).map((v) => `visite:${v.id}`), actions = actionsAt(id).map((a) => `action:${a.id}`), items = itemsAt(id).filter((i) => typeName.has(i.typeId)), due = dueAt(id).map((x) => `echeance:${x.key}`);
    if (visits.length) kids.push(group(`${key}:visites`, t('nav.visits'), 'visit', visits, t('map.visits', { count: visits.length }), '/visites', back));
    if (actions.length) kids.push(group(`${key}:actions`, t('nav.actions'), 'action', actions, t('map.open', { count: actions.length }), id ? `/actions?site=${id}` : '/actions', back));
    const perType = groupBy(items, (i) => i.typeId);
    const kinds = enabled.filter((x) => perType(x.id).length).map((x) => { const ids = perType(x.id).map((i) => `element:${i.id}`); return group(`${key}:type:${x.id}`, x.label, 'inventory', ids, count(ids), `/inventaires/${x.id}`, [...back, `type:${x.id}`]); });
    if (kinds.length) { kids.push(`${key}:inventaires`); add({ id: `${key}:inventaires`, icon: 'inventory', title: t('nav.inventory'), sub: count(items.map((i) => i.id)), state: worst(kinds), share: sum(kinds), kids: [...sorted(kinds), ...back], to: '/inventaires' }); }
    if (due.length) kids.push(group(`${key}:echeances`, t('nav.deadlines'), 'calendar', due, t('map.deadlines', { count: due.length }), '/echeances', back));
    return add({ id: site(id), title, sub, icon, state: worst(kids), share: sum(kids), kids, ...(id ? { to: '/sites' } : {}) });
  };
  const siteIds = d.sites.map((s) => siteNode(s.id, s.name, [t(`sites.types.${s.siteType}`), s.city].filter(Boolean).join(' · '), s.siteType));
  const loose = siteNode(null, t('map.noSite'), t('map.noSiteSub'), 'autre');

  const ids = <T extends { id: string }>(kind: string, rows: T[]) => rows.map((r) => `${kind}:${r.id}`);
  const year = d.day.slice(0, 4), thisYear = visitsAll.filter((v) => isoDay(new Date(v.visitedAt)).startsWith(year)).length;
  add({ id: 'sites', icon: 'site', title: t('nav.sites'), sub: t('map.sites', { count: siteIds.length }), state: worst(siteIds), share: shareOf(siteIds), kids: sorted(siteIds), to: '/sites' });
  add({ id: 'equipes', icon: 'teams', title: t('nav.teams'), sub: t('map.teams', { count: units.length }), state: '', kids: units.map((u) => unit(u.id)), to: '/equipes' });
  const visits = ids('visite', visitsAll), actions = ids('action', openActions), kinds = ids('type', enabled.filter((x) => itemsOf(x.id).length)), due = d.deadlines.map((x) => `echeance:${x.key}`);
  group('visites', t('nav.visits'), 'visit', visits, t('map.thisYear', { count: thisYear }), '/visites');
  group('actions', t('nav.actions'), 'action', actions, t('map.open', { count: actions.length }), '/actions');
  add({ id: 'inventaires', icon: 'inventory', title: t('nav.inventory'), sub: count(live.map((i) => i.id)), state: worst(kinds), share: sum(kinds), kids: sorted(kinds), to: '/inventaires' });
  group('echeances', t('nav.deadlines'), 'calendar', due, t('map.deadlines', { count: due.length }), '/echeances');
  const start = (id: string, kids: string[], sub: string) => add({ id, icon: 'site', title: d.companyName, sub, state: '', share: sum(['visites', 'actions', 'inventaires', 'echeances']), kids });
  start(START, ['sites', 'visites', 'actions', 'equipes', 'inventaires', 'echeances'], t('map.byDomain'));
  start(BY_SITE, [...sorted(siteIds), ...(map.get(loose)!.kids.length ? [loose] : [])], t('map.bySite'));

  // Un lien vers une fiche absente (autre site, fiche supprimée) ne s'affiche pas.
  for (const n of map.values()) n.kids = [...new Set(n.kids)].filter((k) => k !== n.id && map.has(k));
  return map;
}

export type MapBranch = { node: MapNode; leaves: MapNode[]; more: number };
/** `from` : rang de la première branche montrée, parmi `total`. */
export type MapView = { center: MapNode; branches: MapBranch[]; from: number; total: number };
/** Ce qu'on voit autour d'une bulle : ses liens, puis trois liens au plus pour chacun. */
export function viewOf(map: Map<string, MapNode>, id: string, onlyTodo: boolean, page: number, perPage: number): MapView {
  const center = map.get(id) ?? map.get(START)!;
  const around = (n: MapNode) => n.kids.map((k) => map.get(k)!).filter((k) => !onlyTodo || k.state);
  const all = around(center), seen = new Set([center.id, ...center.kids, START]);
  const from = Math.min(page, Math.max(0, Math.ceil(all.length / perPage) - 1)) * perPage;
  return { center, from, total: all.length, branches: all.slice(from, from + perPage).map((node) => {
    const next = around(node).filter((k) => !seen.has(k.id));
    return { node, leaves: next.slice(0, next.length > 3 ? 2 : 3), more: next.length > 3 ? next.length - 2 : 0 };
  }) };
}

/** Répartition montrée à côté de la carte : les fiches réunies par la bulle, sinon ses liens directs. */
export const shareAt = (map: Map<string, MapNode>, n: MapNode): Share => n.share ?? n.kids.reduce<Share>((s, k) => { const x = map.get(k)!.state || 'ok'; return { ...s, [x]: s[x] + 1 }; }, { late: 0, soon: 0, ok: 0 });
/** Fiches à traiter les plus proches de la bulle, les retards d'abord. Les regroupements ne comptent pas : on veut la fiche elle-même. */
export function urgentAt(map: Map<string, MapNode>, from: MapNode, max = 5): MapNode[] {
  const seen = new Set([from.id]), found: MapNode[] = [];
  let ring = [from];
  for (let depth = 0; depth < 3 && ring.length && found.length < max; depth++) {
    const next: MapNode[] = [];
    // Depuis une fiche, on ne remonte pas vers son site : on finirait par lister toute l'entreprise.
    for (const n of ring) if (depth === 0 || n.share) for (const k of n.kids) { const c = map.get(k)!; if (seen.has(k) || (depth === 0 && !from.share && c.share)) continue; seen.add(k); next.push(c); if (!c.share && c.state) found.push(c); }
    ring = next;
  }
  return found.sort((a, b) => RANK[a.state] - RANK[b.state]).slice(0, max);
}
