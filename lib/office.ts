import { strFromU8, unzipSync, type Unzipped } from 'fflate';
import { MAX_COLUMNS, MAX_ROWS, type Sheet, columnWidths } from './files.ts';

/*
 * Turns office files into plain HTML, and spreadsheets into rows. Runs in a
 * Web Worker in the reader's own browser, so attachments never go to an
 * outside service and a file built to hang the reader can be stopped.
 */

const MAX_UNZIPPED = 150_000_000;
const MAX_CELLS = 500_000;
const MAX_SHEETS = 50;
const MAX_SLIDES = 60;
const MAX_TEXT = 100_000;

export type Office = { html: string } | { sheets: Sheet[] };

/** Shown to the reader as is. */
export class PreviewError extends Error {}

export const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

const unescapeXml = (s: string) =>
  s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (whole, hex, dec, name) => {
    if (name) return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[name as string] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
  });

// Node's own windows-1252 decoder gets these wrong, so the tests need this too.
const CP1252 = '€\x81‚ƒ„…†‡ˆ‰Š‹Œ\x8dŽ\x8f\x90‘’“”•–—˜™š›œ\x9džŸ';
const windows1252 = (bytes: Uint8Array) =>
  strFromU8(bytes, true).replace(/[\x80-\x9f]/g, (c) => CP1252[c.charCodeAt(0) - 0x80]);
const utf16 = (bytes: Uint8Array) => new TextDecoder('utf-16le').decode(bytes);

const paragraphs = (text: string) => {
  const lines = text.slice(0, MAX_TEXT).split('\n').map((l) => l.trimEnd()).filter((l) => l.trim());
  if (lines.length === 0) throw new PreviewError('There is no text in this file');
  return lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('');
};

export async function readOffice(bytes: Uint8Array): Promise<Office> {
  const read = bytes[0] === 0x50 && bytes[1] === 0x4b ? await readZipped(bytes)
    : bytes[0] === 0xd0 && bytes[1] === 0xcf ? await readOld(bytes)
    : strFromU8(bytes.subarray(0, 5), true) === '{\\rtf' ? paragraphs(rtfText(strFromU8(bytes, true))) : null;
  if (read) return typeof read === 'string' ? { html: read } : { sheets: read };
  throw new PreviewError("This file can't be previewed");
}

/* ── Zip based: docx, xlsx, pptx, OpenDocument, iWork and plain zips ── */

type Entry = { name: string; size: number };

function readZip(bytes: Uint8Array): { entries: Entry[]; take: (want: (name: string) => boolean) => Unzipped } {
  const entries: Entry[] = [];
  unzipSync(bytes, {
    filter: (f) => {
      entries.push({ name: f.name, size: f.originalSize });
      return false;
    },
  });
  // A tiny file can claim to unpack into gigabytes.
  if (entries.reduce((n, e) => n + e.size, 0) > MAX_UNZIPPED) {
    throw new PreviewError('This file is too big to preview');
  }
  return { entries, take: (want) => unzipSync(bytes, { filter: (f) => want(f.name) }) };
}

async function readZipped(bytes: Uint8Array): Promise<string | Sheet[]> {
  const { entries, take } = readZip(bytes);
  const has = (name: string) => entries.some((e) => e.name === name);

  if (has('word/document.xml')) return docxToHtml(bytes);
  if (entries.some((e) => /^xl\/workbook\./.test(e.name))) return readSheets(bytes);
  if (has('ppt/presentation.xml')) return pptxToHtml(take((n) => /^ppt\/(presentation\.xml|_rels\/|slides\/|media\/)/.test(n)));
  if (has('mimetype') && has('content.xml')) {
    const files = take((n) => n === 'mimetype' || n === 'content.xml');
    if (strFromU8(files.mimetype).includes('spreadsheet')) return readSheets(bytes);
    return openDocumentToHtml(strFromU8(files['content.xml']));
  }
  // Pages, Numbers and Keynote keep a picture of the first page.
  const picture = entries.find((e) => /^(preview|QuickLook\/Thumbnail)\.jpg$/i.test(e.name));
  if (picture && entries.some((e) => /^Index[/.]/.test(e.name))) {
    return `<img alt="First page" src="${dataUrl(picture.name, take((n) => n === picture.name)[picture.name])}">`;
  }
  return listToHtml(entries);
}

function listToHtml(entries: Entry[]): string {
  const files = entries.filter((e) => !e.name.endsWith('/') && !e.name.startsWith('__MACOSX/'));
  if (files.length === 0) throw new PreviewError('This zip file is empty');
  const kb = (n: number) => (n < 1024 ? `${n} B` : n < 1_048_576 ? `${Math.round(n / 1024)} KB` : `${(n / 1_048_576).toFixed(1)} MB`);
  const rows = files.slice(0, 200).map((f) => `<tr><td>${escapeHtml(f.name)}</td><td class="n">${kb(f.size)}</td></tr>`);
  return `<table><thead><tr><th>File</th><th class="n">Size</th></tr></thead><tbody>${rows.join('')}</tbody></table>${more(files.length - 200, 'file')}`;
}

const more = (n: number, what: string) => (n > 0 ? `<p class="more">and ${n} more ${what}${n === 1 ? '' : 's'}</p>` : '');

async function docxToHtml(bytes: Uint8Array): Promise<string> {
  const { default: mammoth } = await import('mammoth');
  const arrayBuffer = bytes.slice().buffer as ArrayBuffer;
  // Browsers read `arrayBuffer`, Node (the tests) reads `buffer`.
  const input = { arrayBuffer, buffer: arrayBuffer } as unknown as { arrayBuffer: ArrayBuffer };
  const { value } = await mammoth.convertToHtml(input);
  if (!value) throw new PreviewError('There is no text in this file');
  return value;
}

const MEDIA: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
};

function dataUrl(name: string, data: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return `data:${MEDIA[name.split('.').pop()!.toLowerCase()]};base64,${btoa(binary)}`;
}

/** What each r:id in a part points to, by file name inside ppt/. */
function relations(files: Unzipped, path: string): Map<string, string> {
  const xml = files[path] ? strFromU8(files[path]) : '';
  return new Map(
    [...xml.matchAll(/<Relationship\b[^>]*>/g)].map(([tag]) => [
      /\bId="([^"]*)"/.exec(tag)?.[1] ?? '',
      (/\bTarget="([^"]*)"/.exec(tag)?.[1] ?? '').replace(/^(\.\.\/|\/ppt\/)/, ''),
    ]),
  );
}

function pptxToHtml(files: Unzipped): string {
  const targets = relations(files, 'ppt/_rels/presentation.xml.rels');
  // The order they're shown in, which can differ from their file numbers.
  const order = [...strFromU8(files['ppt/presentation.xml']).matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/g)]
    .map((m) => targets.get(m[1]))
    .filter((t): t is string => !!t && !!files[`ppt/${t}`]);

  const slides = order.slice(0, MAX_SLIDES).map((target) => {
    const xml = strFromU8(files[`ppt/${target}`]);
    const rels = relations(files, `ppt/${target.replace('slides/', 'slides/_rels/')}.rels`);
    // Titles, text, tables and pictures, in the order the slide holds them.
    const parts = [...xml.matchAll(/<p:sp\b[\s\S]*?<\/p:sp>|<a:tbl\b[\s\S]*?<\/a:tbl>|<p:pic\b[\s\S]*?<\/p:pic>/g)].map(([part]) => {
      if (part.startsWith('<p:pic')) {
        const media = rels.get(/r:embed="([^"]+)"/.exec(part)?.[1] ?? '') ?? '';
        const data = files[`ppt/${media}`];
        return data && MEDIA[media.split('.').pop()!.toLowerCase()] ? `<img alt="" src="${dataUrl(media, data)}">` : '';
      }
      if (part.startsWith('<a:tbl')) {
        const rows = [...part.matchAll(/<a:tr\b[\s\S]*?<\/a:tr>/g)].map(([tr]) =>
          `<tr>${[...tr.matchAll(/<a:tc\b[\s\S]*?<\/a:tc>/g)].map(([tc]) => `<td>${drawingText(tc).map(escapeHtml).join('<br>')}</td>`).join('')}</tr>`);
        return `<table>${rows.join('')}</table>`;
      }
      const title = /<p:ph\b[^>]*type="(title|ctrTitle)"/.test(part);
      return drawingText(part).map((t) => (title ? `<h2>${escapeHtml(t)}</h2>` : `<p>${escapeHtml(t)}</p>`)).join('');
    });
    return parts.join('');
  });
  return slidesToHtml(slides, order.length);
}

function slidesToHtml(slides: string[], total: number): string {
  if (slides.length === 0) throw new PreviewError('There are no slides in this file');
  return slides
    .map((s, i) => `<section><small>Slide ${i + 1}</small>${s || '<p class="more">No text on this slide</p>'}</section>`)
    .join('') + more(total - slides.length, 'slide');
}

/** The paragraphs in a piece of DrawingML. */
const drawingText = (xml: string) =>
  [...xml.matchAll(/<a:p>[\s\S]*?<\/a:p>|<a:p [\s\S]*?<\/a:p>/g)]
    .map(([p]) => unescapeXml(p.replace(/<a:(br|tab)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '')).trim())
    .filter(Boolean);

function openDocumentToHtml(xml: string): string {
  const read = (part: string) =>
    [...part.matchAll(/<text:(h|p)\b[^>]*?(?:\/>|>([\s\S]*?)<\/text:\1>)/g)]
      .map(([, tag, inner = '']) => {
        const text = unescapeXml(inner.replace(/<text:(s|tab|line-break)\b[^>]*>/g, ' ').replace(/<[^>]+>/g, '')).trim();
        return text && (tag === 'h' ? `<h2>${escapeHtml(text)}</h2>` : `<p>${escapeHtml(text)}</p>`);
      })
      .join('');
  const pages = [...xml.matchAll(/<draw:page\b[\s\S]*?<\/draw:page>/g)];
  if (pages.length > 0) {
    // Speaker notes sit inside each page.
    const slides = pages.map(([p]) => read(p.replace(/<presentation:notes\b[\s\S]*?<\/presentation:notes>/g, '')));
    return slidesToHtml(slides.slice(0, MAX_SLIDES), slides.length);
  }
  const html = read(xml);
  if (!html) throw new PreviewError('There is no text in this file');
  return html;
}

/* ── Spreadsheets, old and new ── */

async function readSheets(bytes: Uint8Array): Promise<Sheet[]> {
  const XLSX = await import('xlsx');
  const book = XLSX.read(bytes, { type: 'array', dense: true, sheetRows: MAX_ROWS + 1, cellFormula: false, cellHTML: false, cellStyles: true });
  const visible = book.SheetNames.filter((_, i) => !book.Workbook?.Sheets?.[i]?.Hidden);
  return visible.slice(0, MAX_SHEETS).map((name) => {
    const sheet = book.Sheets[name];
    const { r, c } = XLSX.utils.decode_range(sheet['!fullref'] ?? sheet['!ref'] ?? 'A1').e;
    const cols = Math.min(c + 1, MAX_COLUMNS);
    const max = Math.min(r + 1, MAX_ROWS, Math.floor(MAX_CELLS / cols));
    // From A1, so rows and columns have the numbers they have in Excel.
    const rows = XLSX.utils.sheet_to_json<string[]>(sheet, {
      header: 1, raw: false, defval: '', blankrows: true, range: { s: { r: 0, c: 0 }, e: { r: max - 1, c: cols - 1 } },
    });
    while (rows.length > 0 && rows.at(-1)!.every((cell) => !cell)) rows.pop();
    return {
      name,
      rows,
      widths: columnWidths(rows).map((w, i) => sheet['!cols']?.[i]?.wpx || w),
      merges: (sheet['!merges'] ?? []).map(({ s, e }) => ({ row: s.r, col: s.c, rows: e.r - s.r + 1, cols: e.c - s.c + 1 })),
      cut: r + 1 > max || c + 1 > cols,
    };
  });
}

/* ── Office 97 to 2003, and Outlook messages ── */

async function readOld(bytes: Uint8Array): Promise<string | Sheet[]> {
  const { CFB } = await import('xlsx');
  const file = CFB.read(bytes, { type: 'array' });
  const stream = (name: string): Uint8Array | null => {
    const found = CFB.find(file, `/${name}`);
    return found?.content ? Uint8Array.from(found.content as ArrayLike<number>) : null;
  };
  if (stream('EncryptedPackage')) throw new PreviewError('This file needs a password');
  if (stream('Workbook') ?? stream('Book')) return readSheets(bytes);

  const word = stream('WordDocument');
  if (word) return paragraphs(docText(word, stream));

  const slides = stream('PowerPoint Document');
  if (slides) {
    const text = pptText(slides);
    return slidesToHtml(text.slice(0, MAX_SLIDES).map((s) => (s.length ? s.map((t) => `<p>${escapeHtml(t)}</p>`).join('') : '')), text.length);
  }

  // Outlook .msg: each field is a stream named by its number.
  const field = (id: string) => {
    const wide = stream(`__substg1.0_${id}001F`);
    if (wide) return utf16(wide);
    const narrow = stream(`__substg1.0_${id}001E`);
    return narrow ? windows1252(narrow) : '';
  };
  const [subject, from, body] = [field('0037'), field('0C1A'), field('1000')];
  if (subject || body) return `<h2>${escapeHtml(subject)}</h2><p class="more">${escapeHtml(from)}</p>${body.trim() ? paragraphs(body.replace(/\r/g, '')) : ''}`;
  throw new PreviewError("This file can't be previewed");
}

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** Word 97 to 2003: the text is in pieces, listed in a separate table. */
function docText(word: Uint8Array, stream: (name: string) => Uint8Array | null): string {
  const fib = view(word);
  const flags = fib.getUint16(0x0a, true);
  if (flags & 0x0100) throw new PreviewError('This file needs a password');
  const table = stream(flags & 0x0200 ? '1Table' : '0Table');
  if (!table || fib.getUint16(2, true) < 0xc1) throw new PreviewError('This Word file is too old to preview');

  const length = fib.getUint32(0x4c, true);
  const t = view(table);
  let at = fib.getUint32(0x01a2, true);
  while (t.getUint8(at) === 1) at += 3 + t.getUint16(at + 1, true);
  if (t.getUint8(at) !== 2) throw new PreviewError("This file can't be previewed");
  const count = (t.getUint32(at + 1, true) - 4) / 12;
  const positions = at + 5;
  const pieces = positions + (count + 1) * 4;

  let text = '';
  for (let i = 0; i < count && text.length < Math.min(length, MAX_TEXT); i++) {
    const chars = t.getUint32(positions + (i + 1) * 4, true) - t.getUint32(positions + i * 4, true);
    const raw = t.getUint32(pieces + i * 8 + 2, true);
    const narrow = (raw & 0x40000000) !== 0;
    const start = narrow ? (raw & 0x3fffffff) / 2 : raw;
    text += (narrow ? windows1252 : utf16)(word.subarray(start, start + chars * (narrow ? 1 : 2)));
  }
  return text
    .slice(0, length)
    // A field holds its code, then what it shows. Keep what it shows.
    .replace(/\x13[^\x13-\x15]*\x14/g, '')
    .replace(/\x13[^\x13-\x15]*\x15/g, '')
    .replace(/[\r\x0b\x0c]/g, '\n')
    .replace(/\x07/g, '\t')
    .replace(/[\x00-\x08\x0e-\x1f]/g, '');
}

/** PowerPoint 97 to 2003: nested records, some of which hold text. */
function pptText(bytes: Uint8Array): string[][] {
  const v = view(bytes);
  const outline: string[][] = [];
  const drawn: string[][] = [];
  const walk = (from: number, to: number, into: string[] | null, inOutline: boolean, depth: number) => {
    let current = into;
    for (let at = from; at + 8 <= to; ) {
      const head = v.getUint16(at, true);
      const type = v.getUint16(at + 2, true);
      const start = at + 8;
      const end = Math.min(start + v.getUint32(at + 4, true), to);
      if (type === 1011 && inOutline) outline.push((current = []));
      else if ((type === 4000 || type === 4008) && current) {
        const text = (type === 4000 ? utf16 : windows1252)(bytes.subarray(start, end));
        current.push(...text.split(/[\r\x0b]/).map((l) => l.trim()).filter(Boolean));
      } else if ((head & 15) === 15 && depth < 20) {
        if (type === 1006) {
          const slide: string[] = [];
          drawn.push(slide);
          walk(start, end, slide, false, depth + 1);
        } else if (type === 4080) {
          // The same record also lists masters and notes.
          if (head >> 4 === 0) walk(start, end, null, true, depth + 1);
        } else if (type !== 1016 && type !== 1008) walk(start, end, current, false, depth + 1);
      }
      at = end;
    }
  };
  walk(0, bytes.length, null, false, 0);
  const count = outline.length || drawn.length;
  return Array.from({ length: count }, (_, i) => [...new Set([...(outline[i] ?? []), ...(drawn[i] ?? [])])]);
}

/* ── Rich text ── */

const RTF_SKIP = /^(fonttbl|colortbl|stylesheet|info|pict|object|header|footer|headerf|footerf|themedata|listtable|listoverridetable|generator)$/;

function rtfText(rtf: string): string {
  let out = '';
  let skip = false;
  let fallback = 1;
  let ignore = 0;
  const stack: { skip: boolean; fallback: number }[] = [];
  const add = (s: string) => {
    if (skip) return;
    if (ignore > 0) ignore--;
    else out += s;
  };
  for (const [token, hex, word, number] of rtf.matchAll(/\\'([0-9a-f]{2})|\\([a-z]+)(-?\d+)? ?|\\[^a-z]|[{}]|[^\\{}]/gi)) {
    if (out.length > MAX_TEXT) break;
    if (token === '{') stack.push({ skip, fallback });
    else if (token === '}') {
      const last = stack.pop();
      if (last) ({ skip, fallback } = last);
    } else if (hex) add(windows1252(Uint8Array.of(parseInt(hex, 16))));
    else if (word) {
      if (RTF_SKIP.test(word)) skip = true;
      else if (word === 'par' || word === 'line' || word === 'row' || word === 'sect' || word === 'page') { if (!skip) out += '\n'; }
      else if (word === 'tab' || word === 'cell') { if (!skip) out += '\t'; }
      else if (word === 'uc') fallback = Number(number ?? 1);
      else if (word === 'u' && !skip) {
        out += String.fromCharCode((Number(number) + 65536) % 65536);
        ignore = fallback;
      } else if (word === 'emdash') add('—');
      else if (word === 'endash') add('–');
      else if (word === 'bullet') add('•');
      else if (word === 'lquote' || word === 'rquote') add("'");
      else if (word === 'ldblquote' || word === 'rdblquote') add('"');
    } else if (token === '\\*') skip = true;
    else if (token === '\\\n' || token === '\\\r') { if (!skip) out += '\n'; }
    else if (token === '\\~') add(' ');
    else if (token[0] === '\\') { if ('{}\\'.includes(token[1])) add(token[1]); }
    else if (token !== '\n' && token !== '\r') add(token);
  }
  return out;
}
