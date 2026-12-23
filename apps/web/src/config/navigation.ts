import { can, type Role } from '@preveo/shared';
import type { IconName } from '@preveo/ui';

type Tab = { path: string; label: 'actions' | 'deadlines' | 'sites' | 'teams' | 'members' | 'identity' | 'rules' | 'import' | 'ai' | 'dashboard' | 'map' | 'visits' | 'inventory'; visible: (role: Role) => boolean };
export type Group = { label: 'home' | 'visits' | 'todo' | 'inventory' | 'company' | 'settings'; icon: IconName; tabs: Tab[]; end?: true };
const all = () => true;
/**
 * Ordre et contenu du menu : à modifier ici, sans toucher aux écrans.
 * Une entrée réunit les pages qui vont ensemble ; elles deviennent des onglets en haut de l'écran.
 * Cinq entrées au plus, pour tenir en bas du téléphone et sur un écran d'ordinateur peu haut. « end » : à part, près du compte.
 */
const navigation: Group[] = [
  { label: 'home', icon: 'home', tabs: [{ path: '/', label: 'dashboard', visible: all }, { path: '/carte', label: 'map', visible: all }] },
  { label: 'visits', icon: 'visit', tabs: [{ path: '/visites', label: 'visits', visible: all }] },
  { label: 'todo', icon: 'action', tabs: [{ path: '/actions', label: 'actions', visible: all }, { path: '/echeances', label: 'deadlines', visible: all }] },
  { label: 'inventory', icon: 'inventory', tabs: [{ path: '/inventaires', label: 'inventory', visible: all }] },
  { label: 'company', icon: 'site', tabs: [
    { path: '/sites', label: 'sites', visible: all }, { path: '/equipes', label: 'teams', visible: all },
    { path: '/membres', label: 'members', visible: can.manageMembers }, { path: '/entreprise', label: 'identity', visible: can.manageCompany },
  ] },
  { label: 'settings', icon: 'settings', end: true, tabs: [
    { path: '/reglages', label: 'rules', visible: (r) => r === 'admin' || r === 'editor' }, { path: '/import', label: 'import', visible: (r) => r === 'admin' }, { path: '/ia', label: 'ai', visible: all },
  ] },
];

/** Le menu d'un rôle : les pages interdites et les entrées vides disparaissent. */
export const menuFor = (role: Role): Group[] => navigation.map((g) => ({ ...g, tabs: g.tabs.filter((x) => x.visible(role)) })).filter((g) => g.tabs.length);
/** Entrée à allumer, y compris sur une fiche ouverte depuis une liste. Une tournée appartient aux inventaires. */
export const isInGroup = (g: Group, pathname: string) => g.tabs.some((x) => pathname === x.path || (x.path !== '/' && pathname.startsWith(`${x.path}/`))) || (g.label === 'inventory' && pathname.startsWith('/tournees/'));
