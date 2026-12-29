/** What an attachment can be shown as. Everything else only downloads. */
export type PreviewKind = 'image' | 'pdf' | 'video' | 'audio' | 'table' | 'text' | 'office' | 'none';

const BY_EXTENSION: Record<string, string> = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  avif: 'image/avif', heic: 'image/heic', svg: 'image/svg+xml', pdf: 'application/pdf',
  mp4: 'video/mp4', m4v: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', wav: 'audio/wav', ogg: 'audio/ogg',
};
const SHOWN = new Set(Object.values(BY_EXTENSION));
const TEXT_NAME = /\.(txt|md|log|json|xml|ya?ml|html?|css|m?[jt]sx?|ics|vcf|eml)$/i;

const OFFICE_NAME =
  /\.(do[ct][xm]?|xl[st][xmb]?|xlsb|pp[st][xm]?|pot[xm]?|od[tsp]|rtf|msg|pages|numbers|key|zip)$/i;
const OFFICE_TYPE =
  /officedocument|opendocument|msword|ms-(word|excel|powerpoint|outlook)|^(application|text)\/rtf|zip-compressed|^application\/zip/i;

export const extension = (name: string) => /\.([a-z0-9]{1,8})$/i.exec(name)?.[1].toLowerCase() ?? '';

/** The type to show it as, or null. Many senders label every file "octet-stream". */
export function shownType(type: string, name: string): string | null {
  const given = type.toLowerCase().split(';')[0].trim().replace('image/jpg', 'image/jpeg');
  if (SHOWN.has(given)) return given;
  return given === '' || given === 'application/octet-stream' ? (BY_EXTENSION[extension(name)] ?? null) : null;
}

export function previewKind(type: string, name: string): PreviewKind {
  const shown = shownType(type, name);
  if (shown === 'application/pdf') return 'pdf';
  if (shown) return shown.split('/')[0] as 'image' | 'video' | 'audio';
  if (/^text\/(csv|tab-separated-values)/i.test(type) || /\.(csv|tsv)$/i.test(name)) return 'table';
  if (OFFICE_NAME.test(name) || OFFICE_TYPE.test(type)) return 'office';
  // HTML too, but as its source, never as a page.
  if (/^text\//i.test(type) || TEXT_NAME.test(name)) return 'text';
  return 'none';
}

/** The first rows of a CSV or TSV file. */
export function parseTable(text: string, maxRows = 8, maxColumns = 8): string[][] {
  const first = text.split('\n', 1)[0];
  const comma = first.includes('\t') ? '\t' : first.includes(';') && !first.includes(',') ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const endRow = () => {
    row.push(cell);
    if (row.some((c) => c.trim())) rows.push(row.slice(0, maxColumns));
    row = [];
    cell = '';
  };
  for (let i = 0; i < text.length && rows.length < maxRows; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') cell += text[i++];
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === comma) { row.push(cell); cell = ''; }
    else if (c === '\n') endRow();
    else if (c !== '\r') cell += c;
  }
  if (rows.length < maxRows && (cell || row.length > 0)) endRow();
  return rows;
}

/** One sheet of a spreadsheet, or a whole CSV file. */
export type Sheet = {
  name: string;
  rows: string[][];
  /** Each column's, in pixels. */
  widths: number[];
  merges: { row: number; col: number; rows: number; cols: number }[];
  /** Whether there was more than fits here. */
  cut: boolean;
};

export const MAX_ROWS = 20_000;
export const MAX_COLUMNS = 200;

/** Wide enough for what's in the first rows, within reason. */
export const columnWidths = (rows: string[][]) =>
  Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, c) =>
    Math.min(Math.max(72, 20 + 7.5 * Math.max(...rows.slice(0, 200).map((r) => r[c]?.length ?? 0))), 320));

/** Excel saves some text files as UTF-16, and older programs use Windows' own letters. */
export function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes).replace(/\uFFFD+$/, '');
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes).replace(/\uFFFD+$/, '');
  // A cut can land inside a character.
  const text = new TextDecoder().decode(bytes).replace(/\uFFFD+$/, '');
  return text.includes('\uFFFD') ? new TextDecoder('windows-1252').decode(bytes) : text;
}
