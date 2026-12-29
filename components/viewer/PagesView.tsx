'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type Point, onGestures, resizeAround } from './gestures';
import { Bar, Page, Stage, Zoom, clampZoom } from './parts';

/** Safari ignores touches and keys in a frame that can't run scripts. There, only the page's own policy keeps scripts out. */
const SAFARI = typeof window !== 'undefined' && 'GestureEvent' in window;

/** Pages in a frame that can't run scripts. `pages` go in once it's there. */
export function PagesView({ title, srcDoc, pages, name = 'Page', note, onStep }: {
  title: string; srcDoc: string; pages?: Node[]; name?: 'Page' | 'Slide'; note?: string; onStep: (by: 1 | -1) => void;
}) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [doc, setDoc] = useState<Document | null>(null);
  /** Null follows the window. */
  const [zoom, setZoom] = useState<number | null>(null);
  const [fit, setFit] = useState(1);
  const [at, setAt] = useState({ page: 1, pages: 1 });
  const scale = zoom ?? fit;

  const main = () => doc!.querySelector('main')!;
  const inner = () => main().firstElementChild as HTMLElement;
  const sheets = () => [...inner().children].filter((el) => el.tagName !== 'STYLE') as HTMLElement[];
  const lay = (at: number) => {
    // Safari doesn't resize letters with "zoom" here, so it's done this way.
    inner().style.transform = `scale(${at})`;
    Object.assign(main().style, { width: `${inner().offsetWidth * at}px`, height: `${inner().offsetHeight * at}px` });
  };

  const zoomTo = (to: number | null, where?: Point) => {
    if (!doc) return;
    const { innerWidth, innerHeight } = doc.defaultView!;
    const next = to === null || Math.abs(to - fit) < 0.005 ? null : clampZoom(to);
    resizeAround(doc.documentElement, main(), where ?? { x: innerWidth / 2, y: innerHeight / 3 }, () => lay(next ?? fit));
    // At once: with each finger on something else, a pinch tells every move twice.
    flushSync(() => setZoom(next));
  };
  const pinch = useEffectEvent((by: number, where: Point) => zoomTo(Math.max(scale * by, Math.min(fit, 1)), where));
  const step = useEffectEvent(onStep);
  const measure = useEffectEvent(() => {
    const { innerWidth, innerHeight } = doc!.defaultView!;
    const first = sheets()[0];
    if (!first || !innerWidth) return;
    const [width, height] = [inner().offsetWidth, first.offsetHeight + 24];
    // A slide shows whole. A page is as wide as the window, up to a comfortable size.
    const next = note ? 1 : clampZoom(name === 'Slide' ? Math.min(innerWidth / width, innerHeight / height) : Math.min(1.25, innerWidth / width));
    setFit(next);
    lay(zoom ?? next);
  });
  const look = useEffectEvent(() => {
    const { innerHeight } = doc!.defaultView!;
    // The one you see most of.
    const seen = sheets().map((el) => {
      const { top, bottom, height } = el.getBoundingClientRect();
      return Math.round((Math.min(bottom, innerHeight) - Math.max(top, 0)) / Math.min(height, innerHeight) * 20);
    });
    setAt({ page: seen.indexOf(Math.max(...seen)) + 1, pages: seen.length });
  });
  const click = useEffectEvent((e: MouseEvent) => {
    const a = (e.target as Element).closest?.('a');
    const link = a?.getAttribute('href') ?? a?.getAttribute('xlink:href');
    if (!a || !link) return;
    e.preventDefault();
    if (link.startsWith('#')) return doc!.getElementById(link.slice(1))?.scrollIntoView({ block: 'start' });
    if (/^(https?:|mailto:)/i.test(link)) window.open(link, '_blank', 'noopener,noreferrer');
  });

  useEffect(() => {
    if (!doc) return;
    const box = doc.querySelector('main > div')!;
    if (pages) box.replaceChildren(...pages);
    // It also tells the size right away.
    const watch = new ResizeObserver(() => { measure(); look(); });
    watch.observe(frame.current!);
    // Pictures can still make it longer.
    watch.observe(box);
    const quiet = onGestures(doc, { zoom: pinch, step });
    const stop = new AbortController();
    const { signal } = stop;
    doc.addEventListener('scroll', look, { signal, passive: true });
    doc.addEventListener('click', click, { signal, capture: true });
    // The keys keep working after a click inside.
    doc.addEventListener('keydown', (e) => {
      const { key, metaKey, ctrlKey, altKey, shiftKey } = e;
      if (!frame.current?.dispatchEvent(new KeyboardEvent('keydown', { key, metaKey, ctrlKey, altKey, shiftKey, bubbles: true, cancelable: true }))) e.preventDefault();
    }, { signal });
    return () => { stop.abort(); quiet(); watch.disconnect(); };
  }, [doc, pages]);

  return (
    <>
      <Stage>
        <iframe ref={frame} data-pages title={title} srcDoc={srcDoc}
          // Same origin only so it can be measured and resized. "Modals" is for printing.
          sandbox={`allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-modals${SAFARI ? ' allow-scripts' : ''}`} referrerPolicy="no-referrer"
          onLoad={(e) => setDoc(e.currentTarget.contentDocument)} className="absolute inset-0 size-full" />
      </Stage>
      <Bar>
        {note && <span className="truncate text-xs">{note}</span>}
        {at.pages > 1 && <Page name={name} page={at.page} pages={at.pages} onGo={(n) => sheets()[n - 1]?.scrollIntoView({ block: 'start' })} />}
        <Zoom scale={scale} fitted={zoom === null} onZoom={zoomTo} onFit={() => zoomTo(null)} />
      </Bar>
    </>
  );
}
