/** Tables utilisées par l'API. La source de vérité reste le SQL de drizzle/ (triggers, RLS et droits compris). */
import type { CONSULTATION_BODIES, GROUP_CODES, Role, SiteType, UnitKind } from '@preveo/shared';
import { bigint, boolean, customType, integer, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
const at = (name: string) => timestamp(name, { withTimezone: true });
const id = () => uuid('id').primaryKey().defaultRandom();
const tenant = { organizationId: uuid('organization_id').notNull(), companyId: uuid('company_id').notNull() };
const life = { createdAt: at('created_at').notNull().defaultNow(), deletedAt: at('deleted_at') };

export const users = pgTable('users', {
  id: id(),
  email: text('email').notNull(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: at('last_login_at'),
  totpSecretEnc: bytea('totp_secret_enc'),
  totpEnabledAt: at('totp_enabled_at'),
  totpLastStep: bigint('totp_last_step', { mode: 'number' }),
  recoveryHashes: text('recovery_hashes').array().notNull().default([]),
  deletedAt: at('deleted_at'),
});
export const sessions = pgTable('sessions', {
  id: id(),
  userId: uuid('user_id').notNull(),
  tokenHash: text('token_hash').notNull(),
  clientKind: text('client_kind').$type<'web' | 'native'>().notNull(),
  isSharedDevice: boolean('is_shared_device').notNull().default(false),
  mfaAt: at('mfa_at'),
  deviceLabel: text('device_label'),
  lastSeenAt: at('last_seen_at').notNull().defaultNow(),
  expiresAt: at('expires_at').notNull(),
  revokedAt: at('revoked_at'),
});
export const authTokens = pgTable('auth_tokens', {
  id: id(),
  userId: uuid('user_id').notNull(),
  purpose: text('purpose').$type<'invitation' | 'password_reset'>().notNull(),
  tokenHash: text('token_hash').notNull(),
  expiresAt: at('expires_at').notNull(),
  usedAt: at('used_at'),
});
export const passkeys = pgTable('passkeys', {
  id: id(),
  userId: uuid('user_id').notNull(),
  credentialId: text('credential_id').notNull(),
  publicKey: bytea('public_key').notNull(),
  counter: bigint('counter', { mode: 'number' }).notNull().default(0),
  transports: text('transports').array().notNull().default([]),
  label: text('label').notNull(),
  createdAt: at('created_at').notNull().defaultNow(),
  lastUsedAt: at('last_used_at'),
});
export const passkeyChallenges = pgTable('passkey_challenges', {
  challenge: text('challenge').primaryKey(),
  sessionId: uuid('session_id'),
  expiresAt: at('expires_at').notNull(),
});
export const organizations = pgTable('organizations', {
  id: id(),
  requireMfa: boolean('require_mfa').notNull().default(false),
  name: text('name').notNull(),
  deletedAt: at('deleted_at'),
});
export const organizationMembers = pgTable('organization_members', {
  organizationId: uuid('organization_id').notNull(),
  userId: uuid('user_id').notNull(),
  role: text('role').$type<Role>().notNull(),
  scope: text('scope').$type<'all' | 'assigned'>().notNull(),
  accessVersion: integer('access_version').notNull().default(1),
  /** La personne accepte les rappels par e-mail de cette entreprise. */
  reminders: boolean('reminders').notNull().default(true),
  createdAt: at('created_at').notNull().defaultNow(),
  revokedAt: at('revoked_at'),
});
export const syncCounters = pgTable('sync_counters', { organizationId: uuid('organization_id').primaryKey() });
export const companies = pgTable('companies', {
  id: id(),
  organizationId: uuid('organization_id').notNull(),
  name: text('name').notNull(),
  bceNumber: text('bce_number'),
  groupCode: text('group_code').$type<(typeof GROUP_CODES)[number]>(),
  sector: text('sector'),
  employeeCount: integer('employee_count'),
  hasCppt: boolean('has_cppt'),
  consultationBody: text('consultation_body').$type<(typeof CONSULTATION_BODIES)[number]>(),
  seppName: text('sepp_name'),
  seppTariffGroup: integer('sepp_tariff_group'),
  seppContractDate: text('sepp_contract_date'),
  fiscalYearStartMonth: integer('fiscal_year_start_month').notNull().default(1),
  aiEnabled: boolean('ai_enabled').notNull().default(false),
  aiShareNames: boolean('ai_share_names').notNull().default(false),
  legalForm: text('legal_form'),
  street: text('street'),
  postalCode: text('postal_code'),
  city: text('city'),
  phone: text('phone'),
  email: text('email'),
  website: text('website'),
  logoMediaId: uuid('logo_media_id'),
  brandColor: text('brand_color'),
  secondColor: text('second_color'),
  documentFooter: text('document_footer'),
  escalateAfterDays: integer('escalate_after_days'),
  remindersEnabled: boolean('reminders_enabled').notNull().default(false),
  remindersExternal: boolean('reminders_external').notNull().default(false),
  ...life,
});
export const sites = pgTable('sites', {
  id: id(), ...tenant,
  name: text('name').notNull(),
  siteType: text('site_type').$type<SiteType>().notNull(),
  street: text('street'),
  postalCode: text('postal_code'),
  city: text('city'),
  contactName: text('contact_name'),
  contactPhone: text('contact_phone'),
  contactEmail: text('contact_email'),
  ...life,
});
export const accessGrants = pgTable('access_grants', {
  id: id(), ...tenant,
  userId: uuid('user_id').notNull(),
  siteId: uuid('site_id'),
  permission: text('permission').$type<'read' | 'write'>().notNull(),
  revokedAt: at('revoked_at'),
});
export const orgUnits = pgTable('org_units', {
  id: id(), ...tenant,
  parentId: uuid('parent_id'),
  name: text('name').notNull(),
  kind: text('kind').$type<UnitKind>().notNull(),
  managerUserId: uuid('manager_user_id'),
  managerName: text('manager_name'),
  sortOrder: integer('sort_order').notNull().default(0),
  ...life,
});
export const orgUnitMembers = pgTable('org_unit_members', {
  id: id(), ...tenant,
  unitId: uuid('unit_id').notNull(),
  userId: uuid('user_id').notNull(),
  jobTitle: text('job_title'),
  ...life,
});
export const mediaFiles = pgTable('media_files', {
  id: id(), ...tenant,
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id').notNull(),
  storageKey: text('storage_key'),
  mimeType: text('mime_type').notNull(),
  sizeBytes: bigint('size_bytes', { mode: 'number' }),
  sha256: text('sha256'),
  uploadStatus: text('upload_status').notNull(),
  ...life,
});
export const auditLogs = pgTable('audit_logs', {
  organizationId: uuid('organization_id').notNull(),
  companyId: uuid('company_id'),
  userId: uuid('user_id'),
  action: text('action').$type<'read' | 'create' | 'update' | 'delete' | 'export' | 'share' | 'anonymize'>().notNull(),
  entityType: text('entity_type').notNull(),
  entityId: uuid('entity_id'),
});
