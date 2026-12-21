import { can, type Role } from '@preveo/shared';
import type { IconName } from '@preveo/ui';

/** Ordre et contenu du menu : à modifier ici, sans toucher aux écrans. */
export const navigation: { path: string; label: 'home' | 'teams' | 'sites' | 'members' | 'company'; icon: IconName; visible: (role: Role) => boolean }[] = [
  { path: '/', label: 'home', icon: 'home', visible: () => true },
  { path: '/equipes', label: 'teams', icon: 'teams', visible: () => true },
  { path: '/sites', label: 'sites', icon: 'site', visible: () => true },
  { path: '/membres', label: 'members', icon: 'members', visible: can.manageMembers },
  { path: '/entreprise', label: 'company', icon: 'settings', visible: can.manageCompany },
];
