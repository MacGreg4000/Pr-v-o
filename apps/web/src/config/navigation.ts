import { can, type Role } from '@preveo/shared';
import type { IconName } from '@preveo/ui';

type Label = 'home' | 'visits' | 'actions' | 'deadlines' | 'inventory' | 'more' | 'settings' | 'ai' | 'import' | 'teams' | 'sites' | 'members' | 'company';
/**
 * Ordre et contenu du menu : à modifier ici, sans toucher aux écrans.
 * « phone » : dans le menu du bas du téléphone (cinq places au plus) ; le reste passe par « Plus ».
 */
export const navigation: { path: string; label: Label; icon: IconName; visible: (role: Role) => boolean; phone?: boolean; rail?: false }[] = [
  { path: '/', label: 'home', icon: 'home', visible: () => true, phone: true },
  { path: '/visites', label: 'visits', icon: 'visit', visible: () => true, phone: true },
  { path: '/actions', label: 'actions', icon: 'action', visible: () => true, phone: true },
  { path: '/inventaires', label: 'inventory', icon: 'inventory', visible: () => true, phone: true },
  { path: '/echeances', label: 'deadlines', icon: 'calendar', visible: () => true },
  { path: '/plus', label: 'more', icon: 'more', visible: () => true, phone: true, rail: false },
  { path: '/sites', label: 'sites', icon: 'site', visible: () => true },
  { path: '/equipes', label: 'teams', icon: 'teams', visible: () => true },
  { path: '/membres', label: 'members', icon: 'members', visible: can.manageMembers },
  { path: '/entreprise', label: 'company', icon: 'settings', visible: can.manageCompany },
  { path: '/reglages', label: 'settings', icon: 'edit', visible: (r) => r === 'admin' || r === 'editor' },
  { path: '/ia', label: 'ai', icon: 'ai', visible: () => true },
  { path: '/import', label: 'import', icon: 'upload', visible: (r) => r === 'admin' },
];
