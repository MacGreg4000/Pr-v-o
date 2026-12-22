// Essai de sauvegarde et de restauration dans des conteneurs séparés, effacés à la fin. À relancer chaque trimestre.
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const hex = () => randomBytes(16).toString('hex');
const dir = mkdtempSync(join(tmpdir(), 'preveo-sauvegardes-'));
const env = {
  ...process.env, APP_ENV: 'development', APP_PORT: '8098', PUBLIC_URL: 'http://localhost:8098', POSTGRES_PASSWORD: hex(), APP_DB_PASSWORD: hex(),
  AUTH_ENCRYPTION_KEY: randomBytes(32).toString('base64'), ORGANIZATION_NAME: 'Avant', ADMIN_NAME: 'Claire D.', ADMIN_EMAIL: 'claire.d@exemple.test', ADMIN_PASSWORD: hex(), SEED_DEMO: 'true', SMTP_URL: '', MAIL_FROM: '', BACKUP_DIR: dir,
};
const dc = (...args) => execFileSync('docker', ['compose', '-p', 'preveo_essai', '--env-file', '/dev/null', '--profile', 'restore', ...args], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const sql = (q) => dc('exec', '-T', 'db', 'psql', '-U', 'preveo_admin', '-d', 'preveo', '-Atc', q);
const sh = (service, script) => dc('exec', '-T', service, 'sh', '-c', script);
const now = () => dc('exec', '-T', 'backup', 'sh', '/scripts/backup.sh', 'now');
const status = () => JSON.parse(sh('api', 'cat /status/backup.json')).ok;
const names = () => readdirSync(dir).filter((n) => /^\d{4}-/.test(n)).sort();
const check = (label, ok) => { if (!ok) throw new Error(`ÉCHEC : ${label}`); console.log(`✓ ${label}`); };
const refused = (label, text, fn) => { let out = ''; try { fn(); } catch (e) { out = `${e.stdout}${e.stderr}`; } check(label, out.includes(text)); };
const intact = () => sql('select name from companies') === 'Avant' && sh('api', 'cat /data/media/essai/photo') === 'photo-essai';
let failed = false;
try {
  dc('up', '-d', '--build', '--wait', 'api', 'backup');
  for (let i = 0; i < 30 && !existsSync(join(dir, '.derniere')); i++) await new Promise((r) => setTimeout(r, 1000));
  check('première sauvegarde faite dès le démarrage', names().length === 1 && status());
  sh('api', 'mkdir -p /data/media/essai && printf photo-essai > /data/media/essai/photo');
  const addMedia = (key) => sql(`insert into media_files (organization_id, company_id, entity_type, entity_id, storage_key, mime_type, size_bytes, sha256, upload_status) select organization_id, id, 'company', id, '${key}', 'image/png', 11, encode(sha256('photo-essai'), 'hex'), 'stored' from companies`);
  addMedia('essai/photo');
  now();
  const good = names().at(-1);
  check('sauvegarde complète signalée', status() === true);

  refused("restauration refusée tant que l'app tourne", "l'app tourne encore", () => dc('run', '--rm', '-T', 'restore', good));
  sql("update companies set name = 'Après'");
  sh('api', 'rm /data/media/essai/photo');
  dc('stop', 'api', 'backup');
  dc('run', '--rm', '-T', 'restore', good);
  dc('up', '-d', '--wait', 'api', 'backup');
  check('données et photo effacées, puis retrouvées', intact());

  dc('down', '-v');
  dc('up', '-d', '--wait', 'db');
  dc('run', '--rm', '-T', 'restore', good);
  dc('up', '-d', '--wait', 'api', 'backup');
  check('machine neuve : tout est retrouvé', intact());

  addMedia('essai/absente');
  refused('photo manquante : échec signalé', '1 fichier(s) manquent', now);
  check("l'app voit l'échec", status() === false);
  appendFileSync(join(dir, good, 'base.dump'), 'x');
  dc('stop', 'api', 'backup');
  refused('sauvegarde abîmée refusée', 'est abîmée', () => dc('run', '--rm', '-T', 'restore', good));
  dc('up', '-d', '--wait', 'api');
  check('la base en place est restée intacte', intact());
} catch (e) { failed = true; console.error(e.message, e.stdout ?? '', e.stderr ?? ''); }
finally { dc('down', '-v'); }
process.exit(failed ? 1 : 0);
