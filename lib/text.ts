/** Pure text helpers, shared by the server and the browser. */

export const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/;

export const domainOf = (address: string) => address.slice(address.lastIndexOf('@') + 1);

/** "sales" for sales@you.com, or the whole address when two domains share that name. */
export function shortAddress(address: string, all: string[]): string {
  const name = address.split('@')[0];
  return all.some((a) => a !== address && a.split('@')[0] === name) ? address : name;
}

/** One or two letters for the picture next to a name. */
export function initials(name: string, address: string): string {
  const words = name.split(/[\s@._-]+/).map((w) => /[\p{L}\p{N}]/u.exec(w)?.[0]).filter((c) => c !== undefined);
  const letters = words.length > 1 ? [words[0], words.at(-1)] : [words[0] ?? address[0] ?? '?'];
  return letters.join('').toUpperCase();
}

/** Postgres text can't hold NUL. */
export const clean = (s: string | null | undefined) => (s ?? '').replace(/\0/g, '').trim();

export const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Splits what someone typed in a To box. */
export function parseRecipients(input: string): { ok: string[]; bad: string[] } {
  const all = input.split(/[,;\s]+/).filter(Boolean);
  return {
    ok: [...new Set(all.filter((a) => EMAIL_RE.test(a)))],
    bad: all.filter((a) => !EMAIL_RE.test(a)),
  };
}

const ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", zwnj: '', '#847': '',
};

/** Readable text from an HTML email, for previews and search. Never shown as HTML. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(nbsp|amp|lt|gt|quot|zwnj|#39|#847);/g, (_, name: string) => ENTITIES[name])
    .replace(/[ \t]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Separates a reply from the older email quoted under it. */
export function splitQuoted(text: string): { fresh: string; quoted: string } {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const at = lines.findIndex(
    (line, i) =>
      /^On .{5,200} wrote:$/.test(line.trim()) ||
      // Long addresses push "wrote:" onto the next line.
      (/^On .{5,200}$/.test(line.trim()) && /wrote:$/.test(lines[i + 1]?.trim() ?? '')) ||
      /^-{2,}\s*Original Message\s*-{2,}$/i.test(line.trim()) ||
      (line.startsWith('>') && lines.slice(i).every((l) => l.startsWith('>') || !l.trim())),
  );
  if (at < 1) return { fresh: text.trim(), quoted: '' };
  const fresh = lines.slice(0, at).join('\n').trim();
  // Someone who only forwards has nothing above the quote: show everything.
  return fresh ? { fresh, quoted: lines.slice(at).join('\n').trim() } : { fresh: text.trim(), quoted: '' };
}

const LINK = /\bhttps?:\/\/[^\s<>"]{1,2000}|\bwww\.[^\s<>"]{3,2000}|[\w.+-]{1,64}@[\w-]{1,63}(?:\.[\w-]{1,63}){1,8}/gi;

/** Splits plain text at the web and email addresses in it. */
export function findLinks(text: string): { text: string; href?: string }[] {
  const parts: { text: string; href?: string }[] = [];
  let done = 0;
  for (const m of text.matchAll(LINK)) {
    let found = m[0];
    // The end of a sentence isn't part of the address. A bracket is when it was opened there.
    while (/[.,;:!?'*_\])}\u2019\u201d\u2026]$/.test(found)) {
      if (found.endsWith(')') && found.split('(').length >= found.split(')').length) break;
      found = found.slice(0, -1);
    }
    const href = /^https?:/i.test(found) ? found : /^www\./i.test(found) ? `https://${found}` : `mailto:${found}`;
    if (!URL.canParse(href)) continue;
    if (m.index > done) parts.push({ text: text.slice(done, m.index) });
    parts.push({ text: found, href });
    done = m.index + found.length;
  }
  if (done < text.length) parts.push({ text: text.slice(done) });
  return parts;
}

export const forwardSubject = (subject: string) => (/^fwd?:/i.test(subject) ? subject : `Fwd: ${subject}`);
export const replySubject = (subject: string) => (/^re:/i.test(subject) ? subject : `Re: ${subject}`);

/** Message IDs in a References or In-Reply-To header, newest last. */
export const messageIds = (header: string | undefined): string[] =>
  (header ?? '').match(/<[^<>\s]+>/g) ?? [];

/**
 * Whether the receiving server found the sender's identity failed its own
 * domain's rules. Only the first header counts: Cloudflare adds that one, and
 * anything below it could have been written by the sender.
 */
export function failedChecks(firstAuthResults: string | undefined): boolean {
  if (!firstAuthResults || !/^\s*mx\.cloudflare\.net\s*;/i.test(firstAuthResults)) return false;
  return /\bdmarc=fail\b/i.test(firstAuthResults);
}

/** All attachments on one email. Cloudflare takes 25 MB, and encoding adds a third. */
export const MAX_FILES_BYTES = 18_000_000;
/** Files are uploaded in pieces, because Vercel takes 4.5 MB at a time. */
export const UPLOAD_PIECE = 3_000_000;

export const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
export const MAX_PICTURE_BYTES = 500_000;

/** What a picture really is, going by its contents rather than its name. */
export function pictureType(bytes: Uint8Array): string | null {
  const start = new TextDecoder('latin1').decode(bytes.subarray(0, 1024));
  if (start.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png';
  if (start.startsWith('\xff\xd8\xff')) return 'image/jpeg';
  if (start.startsWith('RIFF') && start.slice(8, 12) === 'WEBP') return 'image/webp';
  if (/^(?:\xef\xbb\xbf)?\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*(?:<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(start)) return 'image/svg+xml';
  return null;
}

export function fileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export type Unsubscribe = { way: 'click' | 'email' | 'page'; to: string };

/** How a List-Unsubscribe header wants to be used: one click if it can, then email, then its page. */
export function unsubscribeWay(header: string | null, click: boolean): Unsubscribe | null {
  const targets = (header ?? '').match(/<[^<>\s]+>/g)?.map((t) => t.slice(1, -1)) ?? [];
  const page = targets.find((t) => /^https:\/\//i.test(t));
  const email = targets.find((t) => /^mailto:/i.test(t));
  if (page && click) return { way: 'click', to: page };
  if (email) return { way: 'email', to: email };
  return page ? { way: 'page', to: page } : null;
}

/** The address, subject and text in a mailto: link. */
export function parseMailto(link: string): { to: string; cc: string; bcc: string; subject: string; body: string } | null {
  try {
    const url = new URL(link);
    if (url.protocol !== 'mailto:') return null;
    const get = (key: string) => [...url.searchParams].find(([k]) => k.toLowerCase() === key)?.[1] ?? '';
    // "+" is an ordinary character in these links, not a space.
    url.search = url.search.replace(/\+/g, '%2B');
    const to = [decodeURIComponent(url.pathname), get('to')].filter(Boolean).join(', ');
    return { to, cc: get('cc'), bcc: get('bcc'), subject: oneLine(get('subject')), body: get('body') };
  } catch {
    return null;
  }
}

/** Mail that a person didn't write, which a vacation reply must never answer. */
export function isAutomatic(header: (key: string) => string | undefined, from: string): boolean {
  const auto = header('auto-submitted')?.trim().toLowerCase();
  return (
    (!!auto && !auto.startsWith('no')) ||
    /^(bulk|list|junk|auto_reply)$/i.test(header('precedence')?.trim() ?? '') ||
    ['list-id', 'list-unsubscribe', 'x-autoreply', 'x-autorespond', 'x-auto-response-suppress', 'feedback-id'].some((k) => header(k) !== undefined) ||
    header('return-path')?.trim() === '<>' ||
    /^(no-?_?reply|do-?_?not-?_?reply|mailer-daemon|postmaster|bounces?|notifications?|alerts?)\b/i.test(from)
  );
}

const pick = (names: [RegExp, string][], text: string) => names.find(([is]) => is.test(text))?.[1] ?? '';

/** "Safari on iPhone", from what a browser says about itself. Most of them also claim to be the others, so the order matters. */
export function deviceName(agent: string): string {
  const browser = pick([
    [/\bEdg/, 'Edge'], [/\bOPR\//, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari'],
  ], agent) || 'A browser';
  const system = pick([
    [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/CrOS/, 'Chromebook'], [/Macintosh/, 'Mac'], [/Windows/, 'Windows'], [/Linux/, 'Linux'],
  ], agent);
  return system ? `${browser} on ${system}` : browser;
}

/** An address or a whole domain that mail can be refused from, written like "@example.com". Null when it's neither. */
export function readSender(typed: string): string | null {
  const text = typed.trim().toLowerCase();
  if (text.length > 320) return null;
  if (EMAIL_RE.test(text) && !text.startsWith('*')) return text;
  const domain = text.replace(/^(https?:\/\/|\*?@)/, '').replace(/\/.*$/, '');
  return EMAIL_RE.test(`a@${domain}`) ? `@${domain}` : null;
}
