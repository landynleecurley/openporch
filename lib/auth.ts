import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import encodeQR from 'qr';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { APP_NAME } from './brand';
import { DEMO } from './config';
import { MIN_KEY, checkPassword, checkTotp, hashPassword, newTotpSecret, seal, totpLink, unseal } from './credentials';
import { query } from './db';
import { visitor } from './demo';
import { deviceName } from './text';

const COOKIE = process.env.NODE_ENV === 'production' ? '__Host-session' : 'inbox_session';
const DAYS = 14;
const MAX_FAILURES = 8;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export async function isSignedIn(): Promise<boolean> {
  if (DEMO) return (await visitor()) !== null;
  const token = (await cookies()).get(COOKIE)?.value;
  return !!token && isOpen(sha256(token), deviceName((await headers()).get('user-agent') ?? ''));
}

/** Also notes that the device is still in use, now and then, and which one it is if that isn't known yet. */
const isOpen = async (hash: string, device = '') =>
  (await query(
    `WITH seen AS (UPDATE sessions SET seen_at = now(), device = coalesce(nullif(device, ''), $2)
                   WHERE token_hash = $1 AND expires_at > now() AND (seen_at IS NULL OR seen_at < now() - interval '15 minutes'))
     SELECT 1 FROM sessions WHERE token_hash = $1 AND expires_at > now()`,
    [hash, device],
  )).length > 0;

// An error isn't remembered, so strangers can't fill the cache.
const wasOpen = unstable_cache(async (hash: string) => {
  if (!(await isOpen(hash))) throw new Error('Not signed in');
  return true;
}, ['session'], { revalidate: 86_400 });

/** Like `isSignedIn`, but the database is only asked now and then. Not for anything that shows mail. */
export async function isKnown(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE)?.value;
  return !!token && wasOpen(sha256(token)).catch(() => false);
}

/** Call in every page, action and route that touches mail. */
export async function requireUser(): Promise<void> {
  if (!(await isSignedIn())) redirect('/login');
}

type Owner = { hash: string; secret: string | null; made: 'env' | 'setup' };

/** Whose mailbox this is, or null when nobody has set it up. The environment wins, which is also the way back in after losing a password. */
export const getOwner = cache(async (): Promise<Owner | null> => {
  const { APP_PASSWORD_HASH: hash, TOTP_SECRET: secret, SETTINGS_KEY: key = '' } = process.env;
  if (hash) return { hash, secret: secret || null, made: 'env' };
  const [row] = await query<{ hash: string; secret: string }>('SELECT password_hash AS hash, totp_secret AS secret FROM owner');
  return row ? { hash: row.hash, secret: unseal(row.secret, key), made: 'setup' } : null;
});

/** Counts a try from this visitor. Before checking it, so parallel guesses can't slip past the limit. */
async function tooMany(): Promise<{ ip: string; stop: boolean }> {
  const h = await headers();
  const ip = sha256(h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local');
  await query(`DELETE FROM login_failures WHERE created_at < now() - interval '15 minutes'`);
  await query('INSERT INTO login_failures (ip) VALUES ($1)', [ip]);
  const [{ n }] = await query<{ n: number }>(
    'SELECT count(*)::int AS n FROM login_failures WHERE ip = $1',
    [ip],
  );
  return { ip, stop: n > MAX_FAILURES };
}

const TOO_MANY = 'Too many tries. Wait 15 minutes.';

/** Whether someone knows the password and has the authenticator app. */
async function prove(password: string, code: string): Promise<{ error: string } | { ip: string }> {
  const owner = await getOwner();
  // On the internet both are required: this mailbox can reset other accounts.
  if (!owner || (owner.made === 'env' && !owner.secret && process.env.VERCEL)) return { error: "Sign-in isn't set up yet." };
  if (owner.made === 'setup' && !owner.secret) {
    return { error: 'SETTINGS_KEY has changed since you set this up. Put the old one back, or make a new password with "npm run password".' };
  }

  const { ip, stop } = await tooMany();
  if (stop) return { error: TOO_MANY };
  const passwordOk = checkPassword(password, owner.hash);
  const codeOk = !owner.secret || checkTotp(code, owner.secret);
  if (!passwordOk || !codeOk) return { error: "That didn't match. Check both and try again." };
  await query('DELETE FROM login_failures WHERE ip = $1', [ip]);
  return { ip };
}

export async function signIn(password: string, code: string): Promise<string | null> {
  const known = await prove(password, code);
  if ('error' in known) return known.error;
  await openSession();
  return null;
}

/** Whether this copy has the key that setting it up needs. */
export function settingsKey(): 'ok' | 'missing' | 'short' {
  const key = process.env.SETTINGS_KEY?.trim() ?? '';
  return key.length >= MIN_KEY ? 'ok' : key ? 'short' : 'missing';
}

const same = (a: string, b: string) => timingSafeEqual(Buffer.from(sha256(a.trim())), Buffer.from(sha256(b.trim())));

/**
 * Whether someone may set this copy up. A new copy is on the internet before
 * it has a password, so they show they put it there: only that person knows
 * its SETTINGS_KEY.
 */
export async function checkClaim(key: string): Promise<{ error: string } | { ip: string }> {
  if (DEMO || (await getOwner())) return { error: 'This copy is already set up. Go to the sign-in page.' };
  if (settingsKey() !== 'ok') return { error: 'Set SETTINGS_KEY first.' };
  const { ip, stop } = await tooMany();
  if (stop) return { error: TOO_MANY };
  return same(key, process.env.SETTINGS_KEY!) ? { ip } : { error: "That isn't this copy's SETTINGS_KEY. Copy it again from where you set it." };
}

/** Makes the first password, and signs in with it. */
export async function claim(key: string, password: string, secret: string, code: string): Promise<string | null> {
  const allowed = await checkClaim(key);
  if ('error' in allowed) return allowed.error;
  const wrong = passwordProblem(password) ?? codeProblem(secret, code);
  if (wrong) return wrong;
  // Two people at once can't both get it.
  const made = await query(
    'INSERT INTO owner (id, password_hash, totp_secret) VALUES (1, $1, $2) ON CONFLICT (id) DO NOTHING RETURNING id',
    [hashPassword(password), seal(secret, process.env.SETTINGS_KEY!)],
  );
  if (made.length === 0) return 'This copy is already set up. Go to the sign-in page.';
  await query('DELETE FROM login_failures WHERE ip = $1', [allowed.ip]);
  await openSession();
  return null;
}

const passwordProblem = (password: string) => (password.length < 8 ? 'Use at least 8 characters for your password.' : null);
const codeProblem = (secret: string, code: string, which = 'That code') => (/^[A-Z2-7]{32}$/.test(secret) && checkTotp(code, secret)
  ? null : `${which} didn't match. Wait for the next one, and check that your phone sets its clock by itself.`);

export type Code = { secret: string; link: string; qr: string };

/** Something for an authenticator app to scan. Drawn here, so the secret goes nowhere else. */
export function newCode(): Code {
  const secret = newTotpSecret();
  const link = totpLink(secret, APP_NAME);
  return { secret, link, qr: `data:image/svg+xml,${encodeURIComponent(encodeQR(link, 'svg', { ecc: 'low', border: 2 }))}` };
}

/** Changes the password, the authenticator app or both, for someone who still has the old ones. Every other device is signed out. */
export async function changeOwner(password: string, code: string, next: { password?: string; secret?: string; code?: string }): Promise<string | null> {
  const owner = await getOwner();
  if (DEMO || owner?.made !== 'setup') return "It can't be changed here.";
  const wrong = (next.password !== undefined && passwordProblem(next.password))
    || (next.secret !== undefined && codeProblem(next.secret, next.code ?? '', 'The code from the new app'));
  if (wrong) return wrong;
  const known = await prove(password, code);
  if ('error' in known) return known.error;
  await query('UPDATE owner SET password_hash = coalesce($1, password_hash), totp_secret = coalesce($2, totp_secret)', [
    next.password === undefined ? null : hashPassword(next.password),
    next.secret === undefined ? null : seal(next.secret, process.env.SETTINGS_KEY!),
  ]);
  await endSessions('others');
  return null;
}

export type Device = { id: string; device: string; place: string; since: number | null; seen: number | null; here: boolean };

const mySession = async () => sha256((await cookies()).get(COOKIE)?.value ?? '');

/** Everywhere you're signed in, this device first. */
export const getDevices = async () => query<Device>(
  `SELECT left(token_hash, 24) AS id, device, place, token_hash = $1 AS here,
          (extract(epoch FROM created_at) * 1000)::float8 AS since, (extract(epoch FROM seen_at) * 1000)::float8 AS seen
   FROM sessions WHERE expires_at > now() ORDER BY here DESC, seen_at DESC NULLS LAST LIMIT 100`,
  [await mySession()],
);

/** Signs out one device, or all of them but this one. */
export const endSessions = async (id: string | 'others') => query(
  `DELETE FROM sessions WHERE token_hash <> $1 AND ($2 = 'others' OR left(token_hash, 24) = $2)`,
  [await mySession(), id],
);

/** Roughly where someone signs in from, on hosts that say so. */
function placeOf(h: Headers): string {
  try {
    return [decodeURIComponent(h.get('x-vercel-ip-city') ?? ''), h.get('x-vercel-ip-country')].filter(Boolean).join(', ').slice(0, 100);
  } catch {
    return '';
  }
}

async function openSession(): Promise<void> {
  const h = await headers();
  await query('DELETE FROM sessions WHERE expires_at < now()');
  const token = randomBytes(32).toString('base64url');
  await query(
    `INSERT INTO sessions (token_hash, expires_at, device, place, created_at, seen_at)
     VALUES ($1, now() + interval '${DAYS} days', $2, $3, now(), now())`,
    [sha256(token), deviceName(h.get('user-agent') ?? ''), placeOf(h)],
  );
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: DAYS * 86_400,
  });
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
  jar.set(COOKIE, '', { path: '/', maxAge: 0, secure: process.env.NODE_ENV === 'production' });
}
