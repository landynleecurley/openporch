import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { unstable_cache } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { DEMO } from './config';
import { checkPassword, checkTotp } from './credentials';
import { query } from './db';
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

export async function signIn(password: string, code: string): Promise<string | null> {
  const hash = process.env.APP_PASSWORD_HASH;
  const secret = process.env.TOTP_SECRET;
  // On the internet both are required: this mailbox can reset other accounts.
  if (!hash || (!secret && process.env.VERCEL)) return "Sign-in isn't set up yet.";

  const h = await headers();
  const ip = sha256(h.get('x-real-ip') ?? h.get('x-forwarded-for')?.split(',')[0].trim() ?? 'local');
  await query(`DELETE FROM login_failures WHERE created_at < now() - interval '15 minutes'`);
  // Counted before checking, so parallel guesses can't slip past the limit.
  await query('INSERT INTO login_failures (ip) VALUES ($1)', [ip]);
  const [{ n }] = await query<{ n: number }>(
    'SELECT count(*)::int AS n FROM login_failures WHERE ip = $1',
    [ip],
  );
  if (n > MAX_FAILURES) return 'Too many tries. Wait 15 minutes.';

  const passwordOk = checkPassword(password, hash);
  const codeOk = !secret || checkTotp(code, secret);
  if (!passwordOk || !codeOk) return "That didn't match. Check both and try again.";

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
  return null;
}

export async function signOut(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
  jar.set(COOKIE, '', { path: '/', maxAge: 0, secure: process.env.NODE_ENV === 'production' });
}
