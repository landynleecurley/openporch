'use client';

import 'pdfjs-dist/legacy/web/pdf_viewer.css';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { EventBus, PDFViewer } from 'pdfjs-dist/legacy/web/pdf_viewer.mjs';
import { ChevronDown, ChevronUp, Lock, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Tool } from '../Tool';
import { type Point, onGestures } from './gestures';
import { Bar, Damaged, Opening, Page, Stage, Zoom, clampZoom } from './parts';
import { loadPdf } from './pdf';

export function PdfView({ file, bytes }: { file: AttachmentRow; bytes: Uint8Array }) {
  const box = useRef<HTMLDivElement>(null);
  const parts = useRef<{ view: PDFViewer; bus: EventBus } | null>(null);
  const [state, setState] = useState<'opening' | 'open' | 'failed'>('opening');
  const [at, setAt] = useState({ page: 1, pages: 0, scale: 1, fitted: true });
  /** Set while a locked file waits for its password. */
  const [lock, setLock] = useState<{ wrong: boolean; answer: (password: string) => void } | null>(null);
  const [finding, setFinding] = useState(false);
  const [found, setFound] = useState<{ current: number; total: number } | null>(null);

  const zoomBy = useEffectEvent((by: number, { x, y }: Point) => {
    // Pages stretch at once, and are drawn again when the fingers rest.
    parts.current?.view.updateScale({ scaleFactor: by, origin: [x, y], drawingDelay: 300 });
  });

  useEffect(() => {
    const el = box.current!;
    const stop = new AbortController();
    const { signal } = stop;
    void (async () => {
      const { open, viewer: lib, AnnotationMode, PasswordResponses } = await loadPdf();
      if (signal.aborted) return;
      const bus = new lib.EventBus();
      const links = new lib.PDFLinkService({ eventBus: bus, externalLinkTarget: lib.LinkTarget.BLANK, externalLinkRel: 'noopener noreferrer' });
      const find = new lib.PDFFindController({ eventBus: bus, linkService: links });
      const view = new lib.PDFViewer({
        container: el, eventBus: bus, linkService: links, findController: find,
        // It knows this one, but its types don't.
        ...{ abortSignal: signal },
        // Forms show what was filled in. Nothing here runs the file's own scripts.
        annotationMode: AnnotationMode.ENABLE, removePageBorders: true, imageResourcesPath: '/pdf/images/',
      });
      links.setViewer(view);
      parts.current = { view, bus };
      const tell = () => setAt({ page: view.currentPageNumber, pages: view.pagesCount, scale: view.currentScale, fitted: view.currentScaleValue === 'auto' });
      bus.on('pagesinit', () => { view.currentScaleValue = 'auto'; setState('open'); tell(); });
      bus.on('pagechanging', tell);
      bus.on('scalechanging', tell);
      bus.on('updatefindmatchescount', (e: { matchesCount: { current: number; total: number } }) => setFound(e.matchesCount));
      bus.on('updatefindcontrolstate', (e: { matchesCount: { current: number; total: number } }) => setFound(e.matchesCount));

      const task = open(bytes);
      signal.addEventListener('abort', () => void task.destroy());
      task.onPassword = (answer: (password: string) => void, why: number) => setLock({ wrong: why === PasswordResponses.INCORRECT_PASSWORD, answer });
      const doc = await task.promise;
      if (signal.aborted) return;
      setLock(null);
      view.setDocument(doc);
      links.setDocument(doc);
      const watch = new ResizeObserver(() => { if (view.currentScaleValue === 'auto') view.currentScaleValue = 'auto'; view.update(); });
      watch.observe(el);
      signal.addEventListener('abort', () => watch.disconnect());
    })().catch((err) => {
      if (signal.aborted) return;
      console.error(err);
      setLock(null);
      setState('failed');
    });
    const quiet = onGestures(el, { zoom: zoomBy });
    return () => { stop.abort(); quiet(); parts.current = null; };
  }, [bytes]);

  const look = (type: '' | 'again', query: string, findPrevious = false) =>
    parts.current?.bus.dispatch('find', { source: null, type, query, caseSensitive: false, entireWord: false, highlightAll: true, findPrevious, matchDiacritics: false });

  if (state === 'failed') return <Damaged file={file} />;
  return (
    <>
      {state === 'opening' && !lock && <Opening />}
      <Stage>
        {/* The app's own size for borders would throw off where the letters sit. */}
        <div ref={box} data-pdf tabIndex={0} role="region" aria-label={file.name} className="absolute inset-0 touch-pan-x touch-pan-y overflow-auto overscroll-contain outline-none">
          <div className="pdfViewer [&_*]:box-content" />
        </div>
      </Stage>
      {lock && (
        <Stage className="grid place-items-center p-6">
          <form className="flex w-full max-w-xs flex-col items-center gap-2 text-center text-sm" onSubmit={(e) => {
            e.preventDefault();
            const password = new FormData(e.currentTarget).get('password');
            setLock(null);
            lock.answer(String(password));
          }}>
            <span className="mb-2 grid size-14 place-items-center rounded-xl bg-muted"><Lock className="size-6" /></span>
            <h2 className="text-base font-medium">This file needs a password</h2>
            <p className="text-muted-foreground">{lock.wrong ? "That isn't it. Try again." : "The sender should have it. It's only used here, to open the file."}</p>
            <Input name="password" type="password" autoComplete="off" autoFocus required aria-label="The file's password" aria-invalid={lock.wrong} className="mt-2" />
            <Button type="submit" className="w-full">Open</Button>
          </form>
        </Stage>
      )}
      {state === 'open' && !finding && (
        <Bar>
          <Page page={at.page} pages={at.pages} onGo={(page) => { if (parts.current) parts.current.view.currentPageNumber = page; }} />
          <Zoom scale={at.scale} fitted={at.fitted}
            onZoom={(to) => { if (parts.current) parts.current.view.currentScale = clampZoom(to); }}
            onFit={() => { if (parts.current) parts.current.view.currentScaleValue = 'auto'; }} />
          <Tool label="Find in this file" data-find onClick={() => setFinding(true)}><Search /></Tool>
        </Bar>
      )}
      {state === 'open' && finding && (
        <Bar className="sm:gap-1">
          <Input autoFocus type="search" aria-label="Find in this file" placeholder="Find" className="h-8 max-w-60 min-w-0 text-foreground"
            onChange={(e) => look('', e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') look('again', e.currentTarget.value, e.shiftKey); }} />
          <span className={cn('min-w-16 text-center whitespace-nowrap', !found && 'invisible')} role="status">{found?.total ? `${found.current} of ${found.total}` : 'Nothing'}</span>
          <Tool label="Previous" disabled={!found?.total} onClick={(e) => look('again', e.currentTarget.parentElement!.querySelector('input')!.value, true)}><ChevronUp /></Tool>
          <Tool label="Next" disabled={!found?.total} onClick={(e) => look('again', e.currentTarget.parentElement!.querySelector('input')!.value)}><ChevronDown /></Tool>
          <Tool label="Stop finding" data-escape onClick={() => { parts.current?.bus.dispatch('findbarclose', { source: null }); setFinding(false); setFound(null); }}><X /></Tool>
        </Bar>
      )}
    </>
  );
}
