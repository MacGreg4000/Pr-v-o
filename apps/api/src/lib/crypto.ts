import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes } from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { Secret, TOTP } from 'otpauth';

/** Compte invité qui n'a pas encore choisi son mot de passe : aucune saisie ne peut correspondre. */
export const NO_PASSWORD = '!';
const ARGON = { memoryCost: 19_456, timeCost: 2, parallelism: 1 }; // Argon2id par défaut

export const hashPassword = (password: string) => hash(password, ARGON);
const decoy = hashPassword(randomBytes(16).toString('hex'));
/** Même durée pour une adresse inconnue : la réponse ne trahit pas l'existence d'un compte. */
export async function verifyPassword(stored: string | undefined, password: string): Promise<boolean> {
  const usable = stored?.startsWith('$argon2') ? stored : undefined;
  const ok = await verify(usable ?? (await decoy), password);
  return Boolean(usable) && ok;
}

export const newToken = () => randomBytes(32).toString('base64url');
export const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

export function encrypt(key: Buffer, plain: string): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key, iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
export function decrypt(key: Buffer, data: Buffer): string {
  const d = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
  d.setAuthTag(data.subarray(12, 28));
  return Buffer.concat([d.update(data.subarray(28)), d.final()]).toString('utf8');
}

const PERIOD = 30;
const totp = (secret: string, label = '') =>
  new TOTP({ issuer: 'Prévéo', label, algorithm: 'SHA1', digits: 6, period: PERIOD, secret: Secret.fromBase32(secret) });
export const newTotpSecret = () => new Secret({ size: 20 }).base32;
export const totpUri = (secret: string, email: string) => totp(secret, email).toString();
/** Renvoie le numéro de la période du code, ou null. Le numéro sert à refuser un code déjà utilisé. */
export function totpStep(secret: string, code: string, now = Date.now()): number | null {
  const delta = totp(secret).validate({ token: code, timestamp: now, window: 1 });
  return delta === null ? null : Math.floor(now / 1000 / PERIOD) + delta;
}

const ALPHABET = 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
export const newRecoveryCodes = () => Array.from({ length: 10 }, () => {
  let code = '';
  while (code.length < 12) { const b = randomBytes(1)[0]!; if (b < 240) code += ALPHABET[b % 30]; }
  return code.replace(/(.{4})(?=.)/g, '$1-');
});
export const recoveryHash = (key: Buffer, code: string) =>
  createHmac('sha256', key).update(code.toUpperCase().replace(/[^A-Z0-9]/g, '')).digest('hex');
