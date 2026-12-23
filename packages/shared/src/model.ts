import { z } from 'zod';
import { isReadableBrandColor, isVisibleSecondColor } from './rules.ts';

// Sans génération de code à la volée : la politique de sécurité de la webapp l'interdit.
z.config({ jitless: true });

export const ROLES = ['admin', 'editor', 'contributor', 'reader'] as const;
export type Role = (typeof ROLES)[number];
export const SITE_TYPES = ['bureau', 'entrepot', 'atelier', 'commerce', 'chantier', 'autre'] as const;
export type SiteType = (typeof SITE_TYPES)[number];
export const GROUP_CODES = ['A', 'B', 'C+', 'C-', 'D'] as const;
export const CONSULTATION_BODIES = ['cppt', 'union_delegation', 'direct'] as const;
export const UNIT_KINDS = ['management', 'department', 'team', 'sipp'] as const;
export type UnitKind = (typeof UNIT_KINDS)[number];
export const PASSWORD_MIN = 12;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

/** Qui peut quoi. Le serveur applique ce tableau ; l'écran s'en sert seulement pour masquer un bouton. */
export const can = {
  manageMembers: (r: Role) => r === 'admin',
  manageCompany: (r: Role) => r === 'admin',
  manageTeams: (r: Role) => r === 'admin',
  manageSites: (r: Role) => r === 'admin' || r === 'editor',
};

const text = (max: number) => z.string().trim().max(max);
/** Champ facultatif : une chaîne vide devient null. */
const optional = (max: number) => text(max).nullable().transform((v) => v || null);
const uuid = z.uuid();

export const emailSchema = z.email().max(254).transform((v) => v.toLowerCase());
export const passwordSchema = z.string().min(PASSWORD_MIN).max(200);
const codeSchema = z.string().trim().min(6).max(20);

export const loginSchema = z.object({
  email: z.string().trim().max(254),
  password: z.string().min(1).max(200),
  code: codeSchema.optional(),
  sharedDevice: z.boolean().default(false),
});
export const forgotSchema = z.object({ email: z.string().trim().max(254) });
export const tokenSchema = z.object({ token: z.string().min(20).max(100) });
export const acceptSchema = tokenSchema.extend({ password: passwordSchema, fullName: text(120).optional() });
export const changePasswordSchema = z.object({ current: z.string().min(1).max(200), next: passwordSchema });
export const codeBodySchema = z.object({ code: codeSchema });
export const profileSchema = z.object({ fullName: text(120).min(1) });
/** La réponse de l'appareil est contrôlée en entier par le serveur ; ici, seulement sa forme. */
const credentialSchema = z.looseObject({ id: z.string().min(1).max(1400), rawId: z.string().max(1400), type: z.literal('public-key'), response: z.looseObject({ clientDataJSON: z.string().max(4000) }) });
export const passkeyStartSchema = z.object({ password: z.string().min(1).max(200) });
export const passkeyRegisterSchema = z.object({ response: credentialSchema });
export const passkeyLoginSchema = z.object({ response: credentialSchema, sharedDevice: z.boolean().default(false) });
export const myRemindersSchema = z.object({ reminders: z.boolean() });

const postal = z.string().trim().regex(/^[1-9]\d{3}$/).or(z.literal('')).nullable().transform((v) => v || null);
const optionalEmail = z.email().max(254).or(z.literal('')).nullable().transform((v) => v || null);

export const companySchema = z.object({
  name: text(160).min(1),
  legalForm: optional(40),
  bceNumber: optional(20),
  street: optional(160),
  postalCode: optional(12),
  city: optional(80),
  phone: optional(40),
  email: optionalEmail,
  website: z.url({ protocol: /^https$/ }).max(200).or(z.literal('')).nullable().transform((v) => v || null),
  brandColor: z.string().toLowerCase().refine(isReadableBrandColor).nullable(),
  secondColor: z.string().toLowerCase().refine(isVisibleSecondColor).nullable(),
  documentFooter: optional(300),
  escalateAfterDays: z.number().int().min(1).max(90).nullable(),
  remindersEnabled: z.boolean(),
  remindersExternal: z.boolean(),
  sector: optional(120),
  employeeCount: z.number().int().min(0).max(1_000_000).nullable(),
  groupCode: z.enum(GROUP_CODES).nullable(),
  consultationBody: z.enum(CONSULTATION_BODIES).nullable(),
  seppName: optional(160),
  seppTariffGroup: z.number().int().min(1).max(5).nullable(),
  seppContractDate: z.iso.date().nullable(),
  fiscalYearStartMonth: z.number().int().min(1).max(12),
}).partial();
export type CompanyInput = z.input<typeof companySchema>;

export const siteSchema = z.object({
  name: text(120).min(1),
  siteType: z.enum(SITE_TYPES),
  street: optional(160).default(null),
  postalCode: postal.default(null),
  city: optional(80).default(null),
  contactName: optional(120).default(null),
  contactPhone: optional(40).default(null),
  contactEmail: optionalEmail.default(null),
});
export type SiteInput = z.input<typeof siteSchema>;

export const accessSchema = z.object({
  role: z.enum(ROLES),
  scope: z.enum(['all', 'assigned']),
  grants: z.array(z.object({ siteId: uuid, permission: z.enum(['read', 'write']) })).max(500).default([]),
});
export type AccessInput = z.input<typeof accessSchema>;
export const inviteSchema = accessSchema.extend({ email: emailSchema, fullName: text(120).min(1) });

export const unitCreateSchema = z.object({
  name: text(120).min(1),
  kind: z.enum(['department', 'team', 'sipp']),
  parentId: uuid,
  managerUserId: uuid.nullable().default(null),
});
export const unitUpdateSchema = unitCreateSchema.omit({ managerUserId: true }).extend({ managerUserId: uuid.nullable() }).partial();
export const memberUnitSchema = z.object({ unitId: uuid.nullable(), jobTitle: optional(80).default(null) });
export type ExportList = 'members' | 'sites' | 'teams' | 'visits' | 'findings' | 'actions' | 'deadlines' | 'inventory' | 'reports' | 'map';
export const exportLogSchema = z.object({ list: z.enum(['members', 'sites', 'teams', 'visits', 'findings', 'actions', 'deadlines', 'inventory', 'reports', 'map']), format: z.enum(['pdf', 'xlsx', 'csv']) });

/* ---- Réponses de l'API ---- */
export type Me = {
  user: { id: string; email: string; fullName: string; totpEnabled: boolean };
  sharedDevice: boolean;
  organizations: { id: string; name: string; role: Role }[];
  organizationId: string;
  organizationName: string;
  role: Role;
  /** 'assigned' : la personne ne voit que certains sites. */
  scope: 'all' | 'assigned';
  /** La personne ne peut pas désactiver son code. */
  codeMandatory: boolean;
  /** La personne reçoit les rappels par e-mail de cette entreprise. */
  reminders: boolean;
  /** Code obligatoire mais pas encore activé : seul l'écran d'activation est accessible. */
  mfaSetupRequired: boolean;
};
/** none : pas encore de sauvegarde ; failed : la dernière a échoué ; late : plus rien depuis plus d'un jour et demi. */
export type BackupStatus = { state: 'ok' | 'none' | 'failed' | 'late'; at: string | null };
/** ready : un serveur d'e-mail est réglé ; lastRun : dernier passage réussi. */
export type ReminderStatus = { ready: boolean; lastRun: string | null };
export type Notification = { id: string; title: string; detail: string; path: string; createdAt: string; readAt: string | null };
/** pushKey : clé publique du serveur ; null si cet appareil ne peut pas recevoir de notifications. */
export type NotificationList = { unread: number; items: Notification[]; pushKey: string | null };
export type Company = {
  id: string; name: string; legalForm: string | null; bceNumber: string | null; street: string | null;
  postalCode: string | null; city: string | null; phone: string | null; email: string | null; website: string | null;
  brandColor: string | null; secondColor: string | null; documentFooter: string | null; escalateAfterDays: number | null; remindersEnabled: boolean; remindersExternal: boolean; logoMediaId: string | null;
  sector: string | null; employeeCount: number | null; groupCode: (typeof GROUP_CODES)[number] | null;
  consultationBody: (typeof CONSULTATION_BODIES)[number] | null; seppName: string | null;
  seppTariffGroup: number | null; seppContractDate: string | null; fiscalYearStartMonth: number;
};
export type Site = {
  id: string; name: string; siteType: SiteType; street: string | null; postalCode: string | null; city: string | null;
  contactName: string | null; contactPhone: string | null; contactEmail: string | null; canWrite: boolean;
};
export type Member = {
  userId: string; email: string; fullName: string; role: Role; scope: 'all' | 'assigned';
  grants: { siteId: string; permission: 'read' | 'write' }[];
  status: 'active' | 'invited'; totpEnabled: boolean; lastLoginAt: string | null;
};
export type Person = { userId: string; fullName: string; unitId: string | null; jobTitle: string | null };
export type OrgUnit = {
  id: string; name: string; kind: UnitKind; parentId: string | null;
  managerUserId: string | null; managerName: string | null;
};
export type Teams = { units: OrgUnit[]; people: Person[]; escalateAfterDays: number | null };
export type Passkey = { id: string; label: string; createdAt: string; lastUsedAt: string | null };
export type Device = { id: string; label: string; lastSeenAt: string; shared: boolean; current: boolean };
/** Lien à transmettre soi-même quand aucun serveur d'e-mail n'est configuré ; sinon null. */
export type InviteResult = { userId: string; link: string | null };
export type ApiError = { error: { code: string; message: string } };
