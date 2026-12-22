import { z } from 'zod';

const envSchema = z.object({
  APP_ENV: z.enum(['development', 'production']).default('production'),
  PORT: z.coerce.number().default(3000),
  PUBLIC_URL: z.url(),
  DATABASE_URL: z.string().min(1),
  AUTH_ENCRYPTION_KEY: z.string().refine((v) => Buffer.from(v, 'base64').length === 32, '32 octets en base64 attendus'),
  MEDIA_DIR: z.string().default('/data/media'),
  BACKUP_STATUS: z.string().optional(),
  ADMIN_CODE_REQUIRED: z.string().optional().transform((v) => v !== 'false'),
  SMTP_URL: z.string().optional().transform((v) => v || null),
  REMINDER_HOUR: z.coerce.number().int().min(0).max(23).default(7),
  MAIL_FROM: z.string().default('Prévéo <no-reply@exemple.test>'),
});

export type Config = {
  /** false : le code à 6 chiffres devient facultatif pour les administrateurs. À réserver aux essais. */
  adminCodeRequired: boolean;
  dev: boolean; port: number; origin: string; secureCookie: boolean; databaseUrl: string;
  key: Buffer; mediaDir: string; smtpUrl: string | null; mailFrom: string;
  /** Heure des rappels, en semaine. */
  reminderHour?: number;
  /** Résultat écrit par le conteneur « backup ». Absent en développement sans Docker. */
  backupStatus?: string | undefined;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = envSchema.safeParse(env);
  if (!r.success) throw new Error(`Configuration invalide : ${r.error.issues.map((i) => `${i.path.join('.')} (${i.message})`).join(', ')}`);
  const e = r.data;
  return {
    adminCodeRequired: e.ADMIN_CODE_REQUIRED,
    dev: e.APP_ENV === 'development', port: e.PORT, origin: new URL(e.PUBLIC_URL).origin,
    secureCookie: e.PUBLIC_URL.startsWith('https:'), databaseUrl: e.DATABASE_URL,
    key: Buffer.from(e.AUTH_ENCRYPTION_KEY, 'base64'), mediaDir: e.MEDIA_DIR, smtpUrl: e.SMTP_URL, mailFrom: e.MAIL_FROM, backupStatus: e.BACKUP_STATUS, reminderHour: e.REMINDER_HOUR,
  };
}
