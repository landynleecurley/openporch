'use client';

import { useEffect, useRef, useState } from 'react';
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
<style>html{color-scheme:light}body{margin:0;padding:16px;background:#fff;color:#1d1f1c;font:15px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}img{max-width:100%;height:auto}</style>
</head><body>${inline}</body></html>`;
}

export function MessageBody({ text, html, files }: { text: string; html: string | null; files: AttachmentRow[] }) {
  const [pictures, setPictures] = useState(false);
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
      <div className="text">
        <p>{fresh || '(empty email)'}</p>
        {quoted && (
          <details>
            <summary>Earlier message</summary>
            <p>{quoted}</p>
          </details>
        )}
      </div>
    );
  }

  const remote = /(?:src|background)\s*=\s*["']?\s*https?:|url\(\s*["']?https?:/i.test(html);
  return (
    <>
      {remote && !pictures && (
        <p className="held">
          Pictures are hidden so the sender can&apos;t tell you opened this.{' '}
          <button type="button" className="link" onClick={() => setPictures(true)}>Show pictures</button>
        </p>
      )}
      <iframe
        ref={ref}
        title="Email"
        // Same origin only so its height can be measured. It still can't run scripts.
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={frame(html, files, pictures)}
        style={{ height }}
      />
    </>
  );
}
