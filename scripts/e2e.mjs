// Lance l'app complète dans des conteneurs séparés, joue le parcours dans Chrome, puis efface tout.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const hex = () => randomBytes(16).toString('hex');
const env = {
  ...process.env, APP_ENV: 'development', APP_BIND: '127.0.0.1', APP_PORT: '8099', PUBLIC_URL: 'http://localhost:8099', POSTGRES_PASSWORD: hex(), APP_DB_PASSWORD: hex(),
  AUTH_ENCRYPTION_KEY: randomBytes(32).toString('base64'), ORGANIZATION_NAME: 'Entreprise Exemple SRL', ADMIN_NAME: 'Claire D.', ADMIN_EMAIL: 'claire.d@exemple.test', ADMIN_PASSWORD: hex(), SEED_DEMO: 'true', /* Le passage du matin ajouterait ses propres notifications au milieu du parcours. */ REMINDER_HOUR: '23', SMTP_URL: '', MAIL_FROM: '', BACKUP_DIR: mkdtempSync(join(tmpdir(), 'preveo-sauvegardes-')),
};
const run = (cmd, args, cwd) => execFileSync(cmd, args, { env: { ...env, E2E_PASSWORD: env.ADMIN_PASSWORD }, stdio: 'inherit', cwd });
const compose = (...args) => run('docker', ['compose', '-p', 'preveo_e2e', '--env-file', '/dev/null', ...args]);
let failed = false;
try {
  compose('up', '-d', '--build', '--wait', '--quiet-pull');
  run('node_modules/.bin/playwright', ['test'], 'apps/web');
} catch { failed = true; try { compose('logs', '--tail', '8', 'api'); } catch { /* rien à montrer */ } }
finally { compose('down', '-v'); }
process.exit(failed ? 1 : 0);
