import { VIEWS, type View } from './types.ts';

/*
 * How links are built:
 *
 *   /mail/inbox                          every address together
 *   /mail/u/0/inbox                      one address, numbered in the order they have in Settings
 *   /mail/u/0/inbox/<code>               a conversation in it
 *   /mail/label/Clients/<code>
 *   /mail/search/from%3Aann+invoice/<code>
 */

export type Place = {
  user?: number;
  folder: View | 'label' | 'search';
  /** The label's name, or what was searched for. */
  name?: string;
  thread?: string;
};

/** Without vowels, so a code never spells a word. */
const LETTERS = 'bcdfghjklmnpqrstvwxzBCDFGHJKLMNPQRSTVWXZ';
const BASE = BigInt(LETTERS.length);
const LENGTH = 25;

/** A conversation's id in letters only, which is shorter and survives a double-click. */
export function toCode(id: string): string {
  let n = BigInt(`0x${id.replaceAll('-', '')}`);
  let code = '';
  for (let i = 0; i < LENGTH; i++, n /= BASE) code = LETTERS[Number(n % BASE)] + code;
  return code;
}

export function fromCode(code: string): string | null {
  if (code.length !== LENGTH) return null;
  let n = BigInt(0);
  for (const letter of code) {
    const at = LETTERS.indexOf(letter);
    if (at < 0) return null;
    n = n * BASE + BigInt(at);
  }
  const hex = n.toString(16).padStart(32, '0');
  return hex.length > 32 ? null : hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

/**
 * Spaces become "+". Next.js can't tell "+" from "%2B" in a
 * path, so a real plus sign is encoded twice.
 */
const encodeName = (name: string) => encodeURIComponent(name.replace(/[%+]/g, encodeURIComponent).replaceAll(' ', '+')).replaceAll('%2B', '+');
const decodeName = (part: string) => decodeURIComponent(decodeURIComponent(part).replaceAll('+', ' '));

export const placeLink = ({ user, folder, name, thread }: Place) => [
  '/mail', ...(user === undefined ? [] : ['u', user]), folder,
  ...(name ? [encodeName(name)] : []), ...(thread ? [toCode(thread)] : []),
].join('/');

/** Reads what comes after /mail/, still encoded. Null when it isn't a list or a conversation. */
export function readPlace(parts: string[]): Place | null {
  const inUser = parts[0] === 'u';
  if (inUser && !/^\d{1,3}$/.test(parts[1] ?? '')) return null;
  const [folder = 'inbox', ...rest] = inUser ? parts.slice(2) : parts;
  const place: Place = { folder: folder as Place['folder'], ...(inUser && { user: Number(parts[1]) }) };
  if (folder === 'label' || folder === 'search') {
    try {
      place.name = decodeName(rest.shift() ?? '').trim();
    } catch { /* Not something we wrote. */ }
    if (!place.name) return null;
  } else if (!VIEWS.includes(folder as View)) return null;
  const code = rest.shift();
  if (code !== undefined) {
    const thread = fromCode(code);
    if (!thread) return null;
    place.thread = thread;
  }
  return rest.length > 0 ? null : place;
}

/** The page asked for before signing in. next.config.ts puts it in the sign-in page's address: "?p=2&next=/mail/inbox". */
export function pageBefore(query: string): string {
  const parts = query.replace(/^\?/, '').split('&').filter(Boolean);
  const [next, rest] = [true, false].map((is) => parts.filter((part) => part.startsWith('next=') === is).join('&'));
  return mailPath(next.slice(5) + (rest && `?${rest}`));
}

/** Where to go after signing in: the page someone asked for, as long as it's one of the mail screens. */
export function mailPath(wanted: unknown): string {
  try {
    const { origin, pathname, search } = new URL(String(wanted), 'http://here');
    return origin === 'http://here' && pathname.startsWith('/mail/') ? pathname + search : '/mail/inbox';
  } catch {
    return '/mail/inbox';
  }
}
