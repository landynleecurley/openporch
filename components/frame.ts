import type { AttachmentRow } from '@/lib/types';

const tiny = (tag: string, side: string) => {
  const size = new RegExp(`(?<![\\w-])${side}\\s*[=:]\\s*["']?\\s*(\\d+)(?![\\d.%])`, 'i').exec(tag);
  return size !== null && Number(size[1]) < 3;
};

/** Leaves out pictures too small to see. They're only there to tell the sender you opened the email. */
export const dropTrackers = (html: string) =>
  html.replace(/<img\b[^<>]*>/gi, (tag) => (tiny(tag, 'width') && tiny(tag, 'height') ? tag.replace(/\bsrc/gi, 'data-src') : tag));

/**
 * An email's own HTML runs in a frame that can't run scripts, submit forms or
 * load anything from the internet but pictures, and those only when it's told
 * to, because loading one tells the sender you opened the email.
 */
export function frame(html: string, files: AttachmentRow[], pictures: boolean): string {
  const images = pictures ? "'self' data: https:" : "'self' data:";
  const inline = dropTrackers(html)
    // Older emails ask for pictures without a secure connection, which this page can't use.
    .replace(/((?<![\w-])(?:src|background)\s*=\s*["']?\s*|url\(\s*["']?)(?:http:)?\/\//gi, '$1https://')
    .replace(/cid:([^"'\s)>]+)/gi, (whole, id: string) => {
      let wanted = id;
      try { wanted = decodeURIComponent(id); } catch { /* Not encoded after all. */ }
      const file = files.find((f) => f.saved && f.contentId === wanted);
      return file ? `/attachments/${file.id}` : whole;
    });
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src ${images}; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<style>
html{color-scheme:light}html[data-look=dark]{color-scheme:dark}
html:root{height:auto!important;overflow:auto hidden}html[data-tall]:root{overflow:auto}
body{margin:0;color:#1d1f1c;font:15px/1.6 system-ui,sans-serif;overflow-wrap:anywhere}[data-look=dark] body{color:#eceae1}[data-look=paper]:not([data-filled]) body{padding:16px}
a{color:#17543f}[data-look=dark] a{color:#8fd0b2}
td,th{overflow-wrap:break-word}pre{white-space:pre-wrap}img{max-width:100%;height:auto}
body>:first-child{margin-top:0}
[data-held]{display:inline-block;box-sizing:border-box;max-width:100%;padding:.4em .7em;border-radius:4px;background:#80808024;color:#62665d;font:12px/1.4 system-ui,sans-serif;text-align:center}
[hidden]{display:none!important}
@media print{html[data-look=dark]{color-scheme:light}[data-look=dark] body{color:#1d1f1c}}
</style>
</head><body>${inline}</body></html>`;
}

/** Whether an email brings its own colors. Those only look right on white, so a dark theme leaves them alone. */
export const hasColors = (html: string) => /<style|\bbgcolor\b|\bbackground\b|background-color|(?<![\w-])color\s*[:=]/i.test(html);

/** `dark` is for emails without colors of their own, `paper` for the others in a dark theme. */
export function setLook(doc: Document, look: 'light' | 'dark' | 'paper') {
  doc.documentElement.dataset.look = look;
  // One with a background goes to the edges by itself.
  doc.documentElement.toggleAttribute('data-filled', doc.defaultView?.getComputedStyle(doc.body).backgroundColor !== 'rgba(0, 0, 0, 0)');
}

/** Whether an email shows pictures from the internet. */
export const hasRemote = (html: string) => /(?<![\w-])(?:src|srcset|background)\s*=\s*["']?\s*(?:https?:)?\/\/|url\(\s*["']?(?:https?:)?\/\//i.test(html);

/** Where the email someone answered starts, in the ways mail apps mark it. */
const QUOTE = '.gmail_quote, .yahoo_quoted, blockquote[type="cite"], #appendonsend, #divRplyFwdMsg, .moz-cite-prefix, .protonmail_quote';

/** The parts of an email that only repeat the one before it. Empty when that's all there is. */
export function repeated(doc: Document): HTMLElement[] {
  const start = doc.querySelector<HTMLElement>(QUOTE);
  if (!start || /^\s*-+\s*forwarded message/i.test(start.textContent ?? '')) return [];
  const before = doc.createRange();
  before.setStart(doc.body, 0);
  before.setEndBefore(start);
  if (!before.toString().trim()) return [];
  // Outlook only marks the beginning: everything after it is quoted too.
  const parts = [start];
  if (start.matches('#appendonsend, #divRplyFwdMsg, .moz-cite-prefix')) {
    for (let next = start.nextElementSibling; next; next = next.nextElementSibling) parts.push(next as HTMLElement);
  }
  // And the empty lines above it.
  for (let last = start.previousSibling; last && !last.textContent?.trim(); last = last.previousSibling) {
    if (last.nodeType !== 1) continue;
    if ((last as HTMLElement).matches('img, hr') || (last as HTMLElement).querySelector('img')) break;
    parts.push(last as HTMLElement);
  }
  return parts;
}

/** Puts what a picture says in its place, instead of a broken picture at full size. */
function standIn(img: HTMLImageElement) {
  const text = img.alt.trim();
  const width = Number.parseInt(img.getAttribute('width') ?? '', 10);
  const mark = img.ownerDocument.createElement('span');
  // One without words is decoration.
  if (text) {
    mark.dataset.held = '';
    mark.textContent = text;
    if (width > 0 && !img.getAttribute('width')?.includes('%')) mark.style.width = `${width}px`;
  }
  img.replaceWith(mark);
}

/** Does that for pictures from the internet, or only for the ones that don't load. */
export function standInForPictures(doc: Document, hidden: boolean) {
  for (const img of [...doc.images]) {
    if (hidden && (/^(https?:)?\/\//i.test(img.getAttribute('src')?.trim() ?? '') || img.srcset)) standIn(img);
    else if (img.complete && img.naturalWidth === 0 && img.currentSrc) standIn(img);
    else img.addEventListener('error', () => standIn(img), { once: true });
  }
}

/** Below this, text gets too small to read, so what's wider scrolls sideways. */
const SMALLEST = 0.5;
/** Some emails grow with their window, which would never end. */
const TALLEST = 20_000;

/** Shrinks an email that's wider than the screen, and says how tall it is then. */
export function fit(doc: Document): number {
  const [root, body] = [doc.documentElement, doc.body];
  body.style.zoom = '';
  const has = root.clientWidth;
  // What sticks out doesn't count the space it should keep on its right.
  const needs = root.scrollWidth + Number.parseFloat(doc.defaultView!.getComputedStyle(body).paddingRight);
  if (has > 0 && root.scrollWidth > has + 1) body.style.zoom = String(Math.max(has / needs, SMALLEST));
  // Room for the bar it scrolls with.
  const height = Math.ceil(root.getBoundingClientRect().height) + (root.scrollWidth > root.clientWidth + 1 ? 16 : 0);
  root.toggleAttribute('data-tall', height > TALLEST);
  return Math.min(height, TALLEST);
}

/** Long web addresses break anywhere. Other words in a table stay whole. */
export function breakLongWords(doc: Document) {
  const texts = doc.createTreeWalker(doc.body, 4);
  while (texts.nextNode()) {
    const parent = texts.currentNode.parentElement;
    if (parent && /\S{28}/.test(texts.currentNode.nodeValue ?? '')) parent.style.overflowWrap = 'anywhere';
  }
}
