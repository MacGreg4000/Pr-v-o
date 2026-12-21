// Crée .env avec des secrets aléatoires. Ne remplace jamais un fichier existant.
// Pour le NAS : node scripts/init-env.mjs nas https://adresse-du-nas   → .env.nas, port 8088
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [target, address] = process.argv.slice(2);
const nas = target === 'nas';
if ((target && !nas) || (nas && !/^https?:\/\/[^/]+$/.test(address ?? ''))) {
  console.error('Usage : node scripts/init-env.mjs [nas https://adresse-du-nas]   (sans / final)');
  process.exit(1);
}
const root = new URL('../', import.meta.url);
const values = {
  POSTGRES_PASSWORD: randomBytes(24).toString('hex'),
  APP_DB_PASSWORD: randomBytes(24).toString('hex'),
  AUTH_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  ADMIN_PASSWORD: randomBytes(12).toString('base64url'),
  ...(nas ? { APP_ENV: 'production', APP_BIND: '0.0.0.0', APP_PORT: '8088', PUBLIC_URL: address, SEED_DEMO: 'false' } : {}),
};
const file = nas ? '.env.nas' : '.env';
const text = readFileSync(new URL('.env.example', root), 'utf8').replace(/^(\w+)=.*$/gm, (line, key) => (key in values ? `${key}=${values[key]}` : line));
try { writeFileSync(new URL(file, root), text, { flag: 'wx', mode: 0o600 }); console.log(`${file} créé. Le mot de passe administrateur est à la ligne ADMIN_PASSWORD.`); }
catch (e) { if (e.code !== 'EEXIST') throw e; console.error(`${file} existe déjà : rien n'a été changé.`); process.exitCode = 1; }
