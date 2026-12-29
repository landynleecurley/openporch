import type { OfficeResult } from '@/lib/office.worker';

const TIME_LIMIT = 15_000;

/** Reads an office file on the side, where one built to hang the reader can be stopped. */
export function convert(bytes: Uint8Array, stop: AbortSignal): Promise<OfficeResult> {
  return new Promise((done) => {
    const worker = new Worker(new URL('../../lib/office.worker.ts', import.meta.url), { type: 'module' });
    const finish = (r: OfficeResult) => { clearTimeout(timer); worker.terminate(); done(r); };
    const timer = setTimeout(() => finish({ problem: 'This file takes too long to preview' }), TIME_LIMIT);
    stop.addEventListener('abort', () => { clearTimeout(timer); worker.terminate(); });
    worker.onmessage = (e: MessageEvent<OfficeResult>) => finish(e.data);
    worker.onerror = () => finish({ problem: "This file can't be previewed" });
    worker.postMessage(bytes);
  });
}

const LOOK = `
html{color-scheme:light;background:#fff}body{margin:0;color:#1d1f1c;font:14px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
h1,h2,h3{line-height:1.25;margin:1em 0 .4em}h1{font-size:21px}h2{font-size:17px}h3{font-size:15px}
body>:first-child,article>:first-child,section>small+*{margin-top:0}p{margin:0 0 .7em}img{max-width:100%;height:auto}
table{border-collapse:collapse;margin:0 0 1em}td,th{border:1px solid #dcdacf;padding:5px 9px;text-align:left;vertical-align:top}
.n{text-align:right!important;font-variant-numeric:tabular-nums}.more,small{color:#62665d}
section{padding:16px 18px;margin:0 0 12px;border:1px solid #dcdacf;border-radius:6px}section small{display:block;margin-bottom:8px}`;

/** Real pages, one under the other on something dark. The inner box is scaled, and the outer one is as big as that looks. */
const PAGES = `
html{-webkit-text-size-adjust:100%;text-size-adjust:100%;color-scheme:light;background:#151714}body{margin:0;touch-action:pan-x pan-y}
main{margin:0 auto;overflow:hidden}main>div{width:max-content;padding:12px 12px 0;transform-origin:0 0}
main>div>:not(style){display:block;margin:0 auto 12px!important;background:#fff;box-shadow:0 1px 6px #0006}
@media print{html{background:none}main{width:auto!important;height:auto!important;overflow:visible}main>div{transform:none!important;padding:0}
main>div>:not(style){margin:0!important;box-shadow:none;break-after:page}}`;

/** The file is only HTML by now, but it's still a stranger's: no scripts, no network. */
const page = (style: string, html: string) => `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer"><style>${style}</style></head><body>${html}</body></html>`;

export const thumbPage = (html: string) => page(`${LOOK}body{zoom:.5;padding:20px}`, html);
export const simplePage = (html: string) => page(`${PAGES}${LOOK.replace('background:#fff', 'background:#151714')}
article{box-sizing:border-box;width:min(816px,100vw - 24px);min-height:60vh;padding:clamp(20px,6vw,56px)}`, `<main><div><article>${html}</article></div></main>`);
export const emptyPages = page(PAGES, '<main><div></div></main>');

export type Pages = { pages: Node[]; name: 'Page' | 'Slide'; close?: () => void };

/** Word's bullets are letters of its own symbol fonts, which others don't have. */
const BULLETS: Record<number, string> = { 0x6f: '□', 0x71: '❑', 0x76: '❖', 0xa7: '▪', 0xa8: '◻', 0xd8: '➢', 0xe0: '→', 0xfc: '✓', 0xfe: '☑' };

const isWord = /\.(do[ct][xm])$/i;
const isSlides = /\.(pp[st][xm]|potx)$/i;

/** A file's real pages, for the kinds that can be drawn. Null for the others. */
export async function drawPages(name: string, type: string, bytes: Uint8Array<ArrayBuffer>): Promise<Pages | null> {
  if (isWord.test(name) || type.includes('wordprocessingml')) {
    const { parseAsync, renderDocument } = await import('docx-preview');
    const options = {
      inWrapper: false, useBase64URL: true, ignoreLastRenderedPageBreak: false,
      // Pieces of web page inside the document, which could hold anything.
      renderAltChunks: false,
    };
    const pages = await renderDocument(await parseAsync(bytes.buffer, options), options);
    for (const p of pages) if (p.nodeName === 'STYLE') {
      p.textContent = p.textContent!.replace(/[\uf000-\uf0ff]/g, (c) => BULLETS[c.charCodeAt(0) & 0xff] ?? '•').replace(/font-family:\s*["']?(Symbol|Wingdings)[^;}]*;?/g, '');
    }
    return { pages, name: 'Page' };
  }
  if (isSlides.test(name) || type.includes('presentationml')) {
    const { RECOMMENDED_ZIP_LIMITS, buildPresentation, parseZip, renderSlide } = await import('@aiden0z/pptx-renderer');
    const deck = buildPresentation(await parseZip(bytes.buffer, RECOMMENDED_ZIP_LIMITS));
    const pictures = new Map<string, string>();
    const slides = deck.slides.map((slide) => renderSlide(deck, slide, {
      // Loading a picture from the internet would tell the sender you opened this.
      externalMedia: 'block', mediaUrlCache: pictures, pdfjs: false, embeddedFontLimits: { maxFaces: 0 },
    }));
    // It measures the letters a moment later, and loses the ones that aren't on a page by then.
    const aside = Object.assign(document.createElement('div'), { inert: true, className: 'invisible fixed top-0 right-full' });
    aside.append(...slides.map((s) => s.element));
    document.body.append(aside);
    await Promise.all([document.fonts.ready, ...slides.map((s) => s.ready)]);
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
    aside.remove();
    return {
      pages: slides.map((s) => s.element),
      name: 'Slide',
      close: () => { for (const s of slides) s.dispose(); for (const url of pictures.values()) URL.revokeObjectURL(url); },
    };
  }
  return null;
}
