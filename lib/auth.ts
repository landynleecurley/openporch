import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { DEMO } from './config';
import { MIN_KEY, checkPassword, checkTotp, hashPassword, seal, unseal } from './credentials';
import { makeTables, query } from './db';
import { visitor } from './demo';

const COOKIE = process.env.NODE_ENV === 'production' ? '__Host-session' : 'inbox_session';
const DAYS = 14;
const MAX_FAILURES = 8;

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export async function isSignedIn(): Promise<boolean> {
  if (DEMO) return (await visitor()) !== null;
  const token = (await cookies()).get(COOKIE)?.value;
  return !!token && isOpen(sha256(token));
}

const isOpen = async (hash: string) =>
  (await query('SELECT 1 FROM sessions WHERE token_hash = $1 AND expires_at > now()', [hash])).length > 0;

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
  const find = () => query<{ hash: string; secret: string }>('SELECT password_hash AS hash, totp_secret AS secret FROM owner');
  const [row] = await find().catch(async (err) => {
    // A new database has no tables yet.
    if ((err as { code?: string }).code !== '42P01') throw err;
    await makeTables();
    return find();
  });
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

export async function signIn(password: string, code: string): Promise<string | null> {
  const owner = await getOwner();
  // On the internet both are required: this mailbox can reset other accounts.
  if (!owner || (owner.made === 'env' && !owner.secret && process.env.VERCEL)) return "Sign-in isn't set up yet.";
  if (owner.made === 'setup' && !owner.secret) {
    return 'SETTINGS_KEY has changed since you set this up. Put the old one back, or make a new password with "npm run password".';
  }

  const { ip, stop } = await tooMany();
  if (stop) return TOO_MANY;
  const passwordOk = checkPassword(password, owner.hash);
  const codeOk = !owner.secret || checkTotp(code, owner.secret);
  if (!passwordOk || !codeOk) return "That didn't match. Check both and try again.";
  await openSession(ip);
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
  if (password.length < 8) return 'Use at least 8 characters for your password.';
  if (!/^[A-Z2-7]{32}$/.test(secret) || !checkTotp(code, secret)) {
    return "That code didn't match. Wait for the next one, and check that your phone sets its clock by itself.";
  }
  // Two people at once can't both get it.
  const made = await query(
    'INSERT INTO owner (id, password_hash, totp_secret) VALUES (1, $1, $2) ON CONFLICT (id) DO NOTHING RETURNING id',
    [hashPassword(password), seal(secret, process.env.SETTINGS_KEY!)],
  );
  if (made.length === 0) return 'This copy is already set up. Go to the sign-in page.';
  await openSession(allowed.ip);
  return null;
}

async function openSession(ip: string): Promise<void> {
  await query('DELETE FROM login_failures WHERE ip = $1', [ip]);
  await query('DELETE FROM sessions WHERE expires_at < now()');
  const token = randomBytes(32).toString('base64url');
  await query(
    `INSERT INTO sessions (token_hash, expires_at) VALUES ($1, now() + interval '${DAYS} days')`,
    [sha256(token)],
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
