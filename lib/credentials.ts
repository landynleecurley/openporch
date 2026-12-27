import {
  createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scryptSync, timingSafeEqual,
} from 'node:crypto';

/** Hyphens rather than $, which .env files treat as a variable. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  return `scrypt-${salt.toString('hex')}-${scryptSync(password, salt, 32).toString('hex')}`;
}

export function checkPassword(password: string, stored: string): boolean {
  const [scheme, salt, hash] = stored.split('-');
  if (scheme !== 'scrypt' || !salt || hash?.length !== 64) return false;
  return timingSafeEqual(scryptSync(password, Buffer.from(salt, 'hex'), 32), Buffer.from(hash, 'hex'));
}

/** Long enough that nobody guesses it, since it also proves who may set this copy up. */
export const MIN_KEY = 20;
export const newSettingsKey = () => randomBytes(32).toString('base64url');

const aesKey = (key: string) => createHash('sha256').update(key).digest();

/** Encrypts a secret for the database, so a copy of the database alone doesn't reveal it. */
export function seal(text: string, key: string): string {
  if (!key) throw new Error('SETTINGS_KEY is not set');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', aesKey(key), iv);
  const data = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), data]).toString('base64');
}

/** Null when the key is a different one, or the text was changed. */
export function unseal(sealed: string, key: string): string | null {
  if (!key) return null;
  const all = Buffer.from(sealed, 'base64');
  try {
    const decipher = createDecipheriv('aes-256-gcm', aesKey(key), all.subarray(0, 12), { authTagLength: 16 });
    decipher.setAuthTag(all.subarray(12, 28));
    return decipher.update(all.subarray(28), undefined, 'utf8') + decipher.final('utf8');
  } catch {
    return null;
  }
}

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function newTotpSecret(): string {
  return [...randomBytes(32)].map((b) => BASE32[b & 31]).join('');
}

function base32Decode(text: string): Buffer {
  let bits = '';
  for (const c of text.toUpperCase().replace(/[^A-Z2-7]/g, '')) {
    bits += BASE32.indexOf(c).toString(2).padStart(5, '0');
  }
  return Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
}

/** RFC 6238: the six digits an authenticator app shows for a 30-second step. */
export function totp(secret: string, step: number): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const mac = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const at = mac[19] & 15;
  return String((mac.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

/** What a QR code tells an authenticator app. */
export const totpLink = (secret: string, name: string) => `otpauth://totp/${name}?secret=${secret}&issuer=${name}`;

/** Allows one step either way, for clocks that are slightly off. */
export function checkTotp(code: string, secret: string, now = Date.now()): boolean {
  const digits = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(digits)) return false;
  const step = Math.floor(now / 30_000);
  return [step - 1, step, step + 1].some((s) =>
    timingSafeEqual(Buffer.from(totp(secret, s)), Buffer.from(digits)),
  );
}
