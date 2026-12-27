'use client';

import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { splitQuoted } from '@/lib/text';
import type { AttachmentRow } from '@/lib/types';

/**
 * An email's own HTML runs in a frame that can't run scripts, submit forms or
 * load anything from the internet. Pictures are held back because loading one
 * tells the sender you opened the email.
 */
function frame(html: string, files: AttachmentRow[], pictures: boolean): string {
  const images = pictures ? "'self' data: https:" : "'self' data:";
  const inline = html.replace(/cid:([^"'\s)>]+)/gi, (whole, id: string) => {
    let wanted = id;
    try { wanted = decodeURIComponent(id); } catch { /* Not encoded after all. */ }
    const file = files.find((f) => f.saved && f.contentId === wanted);
    return file ? `/attachments/${file.id}` : whole;
  });
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src ${images}; form-action 'none'; base-uri 'none'">
<meta name="referrer" content="no-referrer">
<style>html{color-scheme:light}body{margin:0;padding:16px;background:#fff;color:#1d1f1c;font:15px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}[hidden]{display:none!important}</style>
</head><body>${inline}</body></html>`;
}

/** Where the email someone answered starts, in the ways mail apps mark it. */
const QUOTE = '.gmail_quote, .yahoo_quoted, blockquote[type="cite"], #appendonsend, #divRplyFwdMsg, .moz-cite-prefix, .protonmail_quote';

/** The parts of an email that only repeat the one before it. Empty when that's all there is. */
function repeated(doc: Document): HTMLElement[] {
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
  return parts;
}

export function MessageBody({ text, html, files, always = false }: {
  text: string; html: string | null; files: AttachmentRow[];
  /** Show pictures without asking. */
  always?: boolean;
}) {
  const [pictures, setPictures] = useState(always);
  /** Whether the earlier email under this one is folded away. */
  const [quote, setQuote] = useState<'none' | 'folded' | 'open'>('none');
  const [height, setHeight] = useState(160);
  const ref = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let observer: ResizeObserver | undefined;
    const setUp = () => {
      const doc = el.contentDocument;
      if (!doc?.body) return;
      for (const a of doc.querySelectorAll('a')) {
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
      }
      const parts = repeated(doc);
      for (const p of parts) { p.hidden = true; p.dataset.quoted = ''; }
      if (parts.length > 0) setQuote('folded');
      const fit = () => setHeight(Math.min(doc.body.scrollHeight + 4, 20_000));
      fit();
      observer?.disconnect();
      observer = new ResizeObserver(fit);
      observer.observe(doc.body);
    };
    el.addEventListener('load', setUp);
    // On a fresh page the frame can finish before React is listening.
    if (el.contentDocument?.readyState === 'complete') setUp();
    return () => {
      el.removeEventListener('load', setUp);
      observer?.disconnect();
    };
  }, []);

  if (!html) {
    const { fresh, quoted } = splitQuoted(text);
    return (
      <div className="max-w-[68ch] text-[15px]/relaxed wrap-anywhere">
        <p className="whitespace-pre-wrap">{fresh || '(empty email)'}</p>
        {quoted && (
          <details className="mt-3 text-sm text-muted-foreground print:hidden">
            <summary>Earlier message</summary>
            <p className="mt-2 whitespace-pre-wrap">{quoted}</p>
          </details>
        )}
      </div>
    );
  }

  const remote = /(?:src|background)\s*=\s*["']?\s*https?:|url\(\s*["']?https?:/i.test(html);
  return (
    <>
      {remote && !pictures && (
        <p className="mb-2.5 text-sm text-muted-foreground print:hidden">
          Pictures are hidden so the sender can&apos;t tell you opened this.{' '}
          <Button type="button" variant="link" className="h-auto p-0 underline" onClick={() => setPictures(true)}>Show pictures</Button>
        </p>
      )}
      <iframe
        ref={ref}
        title="Email"
        // Same origin only so its height can be measured. It still can't run scripts.
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={frame(html, files, pictures)}
        style={{ height }}
        className="block w-full rounded-md border bg-white"
      />
      {quote !== 'none' && (
        <Button type="button" variant="link" size="sm" className="px-0 text-muted-foreground print:hidden" aria-expanded={quote === 'open'} onClick={() => {
          const doc = ref.current?.contentDocument;
          if (doc) for (const p of doc.querySelectorAll<HTMLElement>('[data-quoted]')) p.hidden = quote === 'open';
          setQuote(quote === 'open' ? 'folded' : 'open');
        }}>{quote === 'open' ? 'Hide earlier message' : 'Show earlier message'}</Button>
      )}
    </>
  );
}
