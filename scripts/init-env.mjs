// Crée .env avec des secrets aléatoires. Ne remplace jamais un fichier existant.
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const secrets = {
  POSTGRES_PASSWORD: randomBytes(24).toString('hex'),
  APP_DB_PASSWORD: randomBytes(24).toString('hex'),
  AUTH_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
  ADMIN_PASSWORD: randomBytes(12).toString('base64url'),
};
const text = readFileSync(new URL('.env.example', root), 'utf8').replace(/^(\w+)=.*$/gm, (line, key) => (key in secrets ? `${key}=${secrets[key]}` : line));
try { writeFileSync(new URL('.env', root), text, { flag: 'wx', mode: 0o600 }); console.log('.env créé. Le mot de passe administrateur est à la ligne ADMIN_PASSWORD.'); }
catch (e) { if (e.code !== 'EEXIST') throw e; console.error('.env existe déjà : rien n\'a été changé.'); process.exitCode = 1; }
