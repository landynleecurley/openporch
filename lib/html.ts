/*
 * Everything you write passes through `cleanHtml`, in the browser when it's
 * pasted and again on the server. Nothing is let through as it was: known tags
 * are written out again from scratch and the rest is dropped.
 */
import { htmlToText } from './text.ts';

const STYLED = ['style'];
const TAGS: Record<string, string[]> = {
  p: STYLED, div: ['style', 'class'], span: STYLED, h1: STYLED, h2: STYLED, h3: STYLED, li: STYLED, blockquote: STYLED,
  ul: [], ol: [], br: [], hr: [], b: [], strong: [], i: [], em: [], u: [], s: [], strike: [], pre: [], code: [],
  font: ['color', 'size'], a: ['href'], img: ['src', 'alt', 'width', 'height'],
};
const VOID = new Set(['br', 'hr', 'img']);
/** Dropped along with what's inside them. */
const HIDDEN = new Set([
  'script', 'style', 'head', 'title', 'template', 'textarea', 'select', 'iframe', 'noscript', 'svg', 'math', 'object', 'xmp',
]);
const STYLES = /^(color|background-color|font-weight|font-style|font-size|text-decoration|text-decoration-line|text-align)$/;

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const decode = (s: string) =>
  s.replace(/&(?:#(\d{1,7})|#x([\da-f]{1,6})|(amp|lt|gt|quot|colon|tab|newline));?/gi, (_, dec, hex, name) => {
    if (name) return { amp: '&', lt: '<', gt: '>', quot: '"', colon: ':', tab: '\t', newline: '\n' }[String(name).toLowerCase()] ?? '';
    const code = dec ? Number(dec) : Number.parseInt(hex, 16);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });

export const DRAFT_FILE = /^\/draft-files\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;

function cleanAttribute(name: string, raw: string): string | null {
  // Browsers ignore control characters inside an address, so don't let them hide anything.
  const value = [...decode(raw)].filter((c) => c >= ' ' && c !== '\x7f').join('').trim();
  switch (name) {
    case 'href': return /^(https?:\/\/|mailto:|tel:)/i.test(value) ? value : null;
    case 'src': return /^(https:\/\/|cid:)/i.test(value) || DRAFT_FILE.test(value) ? value : null;
    case 'class': return value === 'signature' ? value : null;
    case 'alt': return value.slice(0, 500);
    case 'width': case 'height': case 'size': return /^\d{1,4}$/.test(value) ? value : null;
    case 'color': return /^#?\w{3,20}$/.test(value) ? value : null;
    case 'style': {
      const kept = value.split(';').map((s) => s.split(':').map((p) => p.trim())).filter(([key, v, more]) =>
        more === undefined && STYLES.test(key?.toLowerCase() ?? '') && /^[\w\s#%.,()-]{1,80}$/.test(v ?? '') && !/url|expression|var|attr/i.test(v));
      return kept.map(([key, v]) => `${key.toLowerCase()}: ${v}`).join('; ') || null;
    }
    default: return null;
  }
}

export function cleanHtml(input: string): string {
  let out = '';
  let i = 0;
  const open: string[] = [];
  const text = (s: string) => {
    out += s.replace(/\0/g, '').replace(/&(?!(?:#\d{1,7}|#x[\da-f]{1,6}|\w{2,31});)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  };
  const close = (name: string) => {
    while (open.length > 0) {
      const last = open.pop()!;
      out += `</${last}>`;
      if (last === name) return;
    }
  };

  while (i < input.length) {
    const start = input.indexOf('<', i);
    if (start < 0) { text(input.slice(i)); break; }
    text(input.slice(i, start));
    if (input.startsWith('<!--', start)) {
      const end = input.indexOf('-->', start + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    if (!/[a-z/!?]/i.test(input[start + 1] ?? '')) { text('<'); i = start + 1; continue; }
    // The tag ends at the first > outside quotes.
    let end = start + 1;
    let quote = '';
    for (; end < input.length; end++) {
      const c = input[end];
      if (quote) { if (c === quote) quote = ''; }
      else if (c === '"' || c === "'") quote = c;
      else if (c === '>') break;
    }
    if (end >= input.length) break;
    const tag = input.slice(start + 1, end);
    i = end + 1;
    const [, slash, name] = /^(\/?)([a-z][a-z0-9]*)/i.exec(tag)?.map((s) => s.toLowerCase()) ?? [];
    if (!name) continue;
    if (HIDDEN.has(name)) {
      if (slash || tag.endsWith('/')) continue;
      const after = input.slice(i).search(new RegExp(`</${name}[\\s/>]`, 'i'));
      if (after < 0) break;
      i += after;
      continue;
    }
    if (!Object.hasOwn(TAGS, name)) continue;
    if (slash) { if (open.includes(name)) close(name); continue; }
    let attributes = '';
    const seen = new Set<string>();
    for (const [, key, a, b, c] of tag.slice(name.length).matchAll(/([^\s=>"'/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
      const attribute = key.toLowerCase();
      if (!TAGS[name].includes(attribute) || seen.has(attribute)) continue;
      seen.add(attribute);
      const value = cleanAttribute(attribute, a ?? b ?? c ?? '');
      if (value !== null) attributes += ` ${attribute}="${escapeHtml(value)}"`;
    }
    if (name === 'img' && !attributes.includes(' src=')) continue;
    out += `<${name}${attributes}>`;
    if (!VOID.has(name)) open.push(name);
  }
  close('');
  return out;
}

/** The plain version that goes along with a formatted email. */
export function writtenText(html: string): string {
  return htmlToText(
    html
      .replace(/<li[^>]*>/g, '- ')
      .replace(/<hr>/g, '\n---\n')
      .replace(/<img[^>]*?alt="([^"]*)"[^>]*>/g, '$1')
      .replace(/<a href="([^"]*)">([\s\S]*?)<\/a>/g, (_, href: string, inside: string) => {
        const label = htmlToText(inside);
        const url = href.replace(/^(mailto|tel):/, '');
        return !label || url.replace(/\/$/, '') === label.replace(/\/$/, '') ? inside : `${inside} (${url})`;
      })
      .replace(/<\/(ul|ol|blockquote|pre)>/g, '\n')
      // An editor wraps each line in a block, and an empty line is a break inside one.
      .replace(/<(p|div)[^>]*><br><\/\1>/g, '<br>'),
  );
}

/** Whether there's nothing in it that plain text can't show. */
export const isPlain = (html: string) => !/<(?!\/?(?:div|p|br)\b)/.test(html) && !/ style=/.test(html);

export const textToHtml = (text: string) =>
  text.split('\n').map((line) => `<div>${escapeHtml(line) || '<br>'}</div>`).join('');

/** Someone else's email, ready to sit inside ours. */
export const quotedHtml = (html: string) =>
  html
    .replace(/<!doctype[^>]*>|<!--[\s\S]*?-->/gi, '')
    .replace(/<(script|title)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(html|head|body|meta|link|base)\b[^>]*>/gi, '');
