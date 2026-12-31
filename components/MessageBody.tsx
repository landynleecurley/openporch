'use client';

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import { Ellipsis, ImageOff } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { textToHtml } from '@/lib/html';
import { findLinks, parseMailto, splitQuoted } from '@/lib/text';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { breakLongWords, dropTrackers, fit, frame, hasColors, hasRemote, repeated, setLook, standInForPictures } from './frame';
import { useMail } from './Mail';

const DARK = '(prefers-color-scheme: dark)';
const onScheme = (changed: () => void) => {
  const query = matchMedia(DARK);
  query.addEventListener('change', changed);
  return () => query.removeEventListener('change', changed);
};

/** Shows and hides the older email under this one. */
function Earlier({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const label = open ? 'Hide earlier message' : 'Show earlier message';
  return (
    <Button type="button" variant="secondary" aria-expanded={open} aria-label={label} title={label} onClick={onToggle}
      className="mt-3 h-5 rounded-full px-2.5 text-muted-foreground has-[>svg]:px-2.5 max-md:h-7 print:hidden"><Ellipsis /></Button>
  );
}

export function MessageBody({ text, html, files, suspicious, spam }: {
  text: string; html: string | null; files: AttachmentRow[]; suspicious: boolean;
  /** Whether it's in Spam. */
  spam: boolean;
}) {
  const mail = useMail();

  /** Email links open a new email here, and links in spam and suspicious emails ask first. */
  const follow = (e: Pick<Event, 'preventDefault'>, a: HTMLAnchorElement) => {
    const to = parseMailto(a.href);
    if (to) {
      e.preventDefault();
      const { body, ...rest } = to;
      mail.write({ ...rest, ...(body && { html: textToHtml(body) }) });
    } else if (suspicious || spam) {
      e.preventDefault();
      const { href, host } = a;
      void mail.confirm({ title: 'Open this link?', text: `It goes to ${host || href.slice(0, 80)}. Only open it if you trust this email.`, yes: 'Open it', bad: true })
        .then((yes) => { if (yes) window.open(href, '_blank', 'noopener,noreferrer'); });
    }
  };

  if (!html) return <TextBody text={text} follow={follow} />;
  return <HtmlBody html={html} files={files} always={mail.prefs.pictures && !suspicious && !spam} follow={follow} />;
}

type Follow = (e: Pick<Event, 'preventDefault'>, a: HTMLAnchorElement) => void;

function TextBody({ text, follow }: { text: string; follow: Follow }) {
  const [open, setOpen] = useState(false);
  const { fresh, quoted } = splitQuoted(text);
  // What mail apps put above a signature.
  const end = /\n-- ?\n(?![\s\S]*\n-- ?\n)/.exec(fresh)?.index ?? fresh.length;
  const linked = (s: string) => findLinks(s).map((p, i) => (p.href
    ? <a key={i} href={p.href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2" onClick={(e) => follow(e, e.currentTarget)}>{p.text}</a>
    : p.text));
  return (
    // The same letters as HTML emails, which can't load this page's font.
    <div className="text-[15px]/[1.6] wrap-anywhere" style={{ fontFamily: 'system-ui, sans-serif' }}>
      {fresh ? <p className="whitespace-pre-wrap">{linked(fresh.slice(0, end))}</p> : <p className="text-muted-foreground">This email has no text.</p>}
      {end < fresh.length && <p className="mt-4 whitespace-pre-wrap text-muted-foreground">{linked(fresh.slice(end).replace(/^\n-- ?\n/, ''))}</p>}
      {quoted && <Earlier open={open} onToggle={() => setOpen(!open)} />}
      {quoted && open && <p className="mt-3 border-l-2 pl-3 whitespace-pre-wrap text-muted-foreground print:hidden">{linked(quoted)}</p>}
    </div>
  );
}

function HtmlBody({ html, files, always, follow }: {
  html: string; files: AttachmentRow[]; follow: Follow;
  /** Show pictures without asking. */
  always: boolean;
}) {
  const { theme } = useMail().prefs;
  const [asked, setAsked] = useState(false);
  const pictures = always || asked;
  /** Whether the earlier email under this one is folded away. */
  const [quote, setQuote] = useState<'none' | 'folded' | 'open'>('none');
  /** Nothing shows until it has its size and colors. */
  const [height, setHeight] = useState<number | null>(null);
  const ref = useRef<HTMLIFrameElement>(null);
  const system = useSyncExternalStore(onScheme, () => matchMedia(DARK).matches, () => false);
  const dark = theme === 'dark' || (theme !== 'light' && system);
  const look = !dark ? 'light' : hasColors(html) ? 'paper' : 'dark';

  const prepare = useEffectEvent((doc: Document) => {
    setLook(doc, look);
    standInForPictures(doc, !pictures);
    breakLongWords(doc);
    for (const a of doc.querySelectorAll('a')) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      // Where it really goes, for windows that don't say.
      a.title ||= a.href;
    }
    const parts = repeated(doc);
    for (const p of parts) { p.hidden = quote !== 'open'; p.dataset.quoted = ''; }
    if (parts.length > 0 && quote === 'none') setQuote('folded');
  });
  const click = useEffectEvent((e: MouseEvent) => {
    const a = (e.target as Element).closest?.<HTMLAnchorElement>('a[href]');
    if (!a) return;
    const spot = a.getAttribute('href')!;
    if (!spot.startsWith('#')) return follow(e, a);
    // A link to further down the same email.
    e.preventDefault();
    const doc = a.ownerDocument;
    (doc.getElementById(spot.slice(1)) ?? doc.getElementsByName(spot.slice(1))[0])?.scrollIntoView({ block: 'start' });
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let done: Document | null = null;
    let next = 0;
    let observer: ResizeObserver | undefined;
    const measure = () => { if (done?.body) setHeight(fit(done)); };
    const setUp = () => {
      const doc = el.contentDocument;
      if (!doc?.body || doc.URL === 'about:blank' || doc === done) return;
      done = doc;
      prepare(doc);
      measure();
      observer = new ResizeObserver(() => { cancelAnimationFrame(next); next = requestAnimationFrame(measure); });
      observer.observe(doc.body);
      doc.addEventListener('click', click);
      // Shortcuts keep working after a click inside the email.
      doc.addEventListener('keydown', (e) => {
        const { key, metaKey, ctrlKey, altKey, shiftKey, repeat } = e;
        if (!el.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey, ctrlKey, altKey, shiftKey, repeat, bubbles: true, cancelable: true }))) e.preventDefault();
      });
    };
    // It's there before its pictures are, which "load" waits for.
    const check = () => {
      if (el.contentDocument?.readyState !== 'loading') setUp();
      if (!done) next = requestAnimationFrame(check);
    };
    el.addEventListener('load', setUp);
    check();
    return () => {
      el.removeEventListener('load', setUp);
      cancelAnimationFrame(next);
      observer?.disconnect();
    };
  }, [pictures]);

  useEffect(() => {
    const doc = ref.current?.contentDocument;
    if (doc) setLook(doc, look);
  }, [look]);

  return (
    <>
      {!pictures && hasRemote(dropTrackers(html)) && (
        <div className="mb-3 flex items-center gap-2.5 rounded-lg bg-muted py-1.5 pr-1.5 pl-3 text-[13px]/snug text-muted-foreground print:hidden">
          <ImageOff className="size-4 shrink-0" />
          <span className="mr-auto">Pictures are hidden<span className="hidden @md:inline"> so the sender can&apos;t tell you opened this</span>.</span>
          <Button type="button" variant="outline" size="sm" className="text-foreground" onClick={() => setAsked(true)}>Show pictures</Button>
        </div>
      )}
      <iframe
        key={String(pictures)}
        ref={ref}
        title="Email"
        // Same origin only so its height can be measured. It still can't run scripts.
        sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
        srcDoc={frame(html, files, pictures)}
        style={{ height: height ?? 160 }}
        className={cn('block w-full rounded-lg', height === null && 'opacity-0')}
      />
      {quote !== 'none' && (
        <Earlier open={quote === 'open'} onToggle={() => {
          const doc = ref.current?.contentDocument;
          if (doc) for (const p of doc.querySelectorAll<HTMLElement>('[data-quoted]')) p.hidden = quote === 'open';
          setQuote(quote === 'open' ? 'folded' : 'open');
        }} />
      )}
    </>
  );
}
