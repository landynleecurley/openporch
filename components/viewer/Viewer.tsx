'use client';

import { type RefObject, useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, Download, ExternalLink, Printer, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { MAX_COLUMNS, MAX_ROWS, columnWidths, decodeText, extension, parseTable, previewKind, shownType } from '@/lib/files';
import { escapeHtml } from '@/lib/html';
import { fileSize } from '@/lib/text';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SaveLink } from '../SaveLink';
import { Tool } from '../Tool';
import { onGestures, scrollsSideways } from './gestures';
import { ImageView } from './ImageView';
import { MediaView } from './MediaView';
import { OfficeView } from './OfficeView';
import { Bar, FileName, Stage, Trouble, WithBytes, download } from './parts';
import { PdfView } from './PdfView';
import { SheetView } from './SheetView';

const MAX_TEXT = 1_000_000;

/** Prints one page on its own, without the mail around it. */
function printAlone(what: { src: string } | { srcdoc: string }) {
  const was = document.activeElement as HTMLElement | null;
  const frame = Object.assign(document.createElement('iframe'), { className: 'fixed right-full size-px', onload: () => {
    try {
      frame.contentWindow!.focus();
      frame.contentWindow!.print();
    } catch {
      // Firefox keeps its PDF viewer to itself, but that has its own print button.
      if ('src' in what) window.open(what.src, '_blank', 'noopener');
    }
    was?.focus();
  } }, what);
  document.body.append(frame);
  // It has to stay while the print window is open.
  setTimeout(() => frame.remove(), 300_000);
}

function TextView({ file, bytes }: { file: AttachmentRow; bytes: Uint8Array }) {
  const text = useMemo(() => decodeText(bytes), [bytes]);
  if (!text.trim()) return <Trouble file={file} title="This file is empty">There is nothing in it to show.</Trouble>;
  return (
    <>
      <Stage>
        <div tabIndex={0} role="region" aria-label={file.name} className="absolute inset-0 overflow-auto overscroll-contain p-3 outline-none">
          <pre data-text data-scheme="light" className="mx-auto min-h-full max-w-4xl bg-background p-5 font-mono text-[13px]/relaxed wrap-anywhere whitespace-pre-wrap text-foreground sm:p-8">{text.slice(0, MAX_TEXT)}</pre>
        </div>
      </Stage>
      <Bar className="text-xs">{text.length > MAX_TEXT ? 'Only the first part is shown. Download it to see the rest.' : `${text.trimEnd().split('\n').length.toLocaleString('en-US')} lines`}</Bar>
    </>
  );
}

function TableView({ file, bytes }: { file: AttachmentRow; bytes: Uint8Array }) {
  const sheets = useMemo(() => {
    const rows = parseTable(decodeText(bytes), MAX_ROWS + 1, MAX_COLUMNS);
    return [{ name: file.name, rows: rows.slice(0, MAX_ROWS), widths: columnWidths(rows), merges: [], cut: rows.length > MAX_ROWS }];
  }, [file.name, bytes]);
  return <SheetView file={file} sheets={sheets} />;
}

function View({ file, box, onStep }: { file: AttachmentRow; box: RefObject<HTMLDivElement | null>; onStep: (by: 1 | -1) => void }) {
  const kind = previewKind(file.type, file.name);
  const step = useEffectEvent(onStep);
  useEffect(() => onGestures(box.current!, { step }), [box]);
  switch (kind) {
    case 'image': return <ImageView file={file} />;
    case 'video': case 'audio': return <MediaView file={file} kind={kind} />;
    case 'pdf': return <WithBytes file={file}>{(bytes) => <PdfView file={file} bytes={bytes} />}</WithBytes>;
    case 'office': return <WithBytes file={file}>{(bytes) => <OfficeView file={file} bytes={bytes} onStep={onStep} />}</WithBytes>;
    case 'table': return <WithBytes file={file}>{(bytes) => <TableView file={file} bytes={bytes} />}</WithBytes>;
    case 'text': return <WithBytes file={file}>{(bytes) => <TextView file={file} bytes={bytes} />}</WithBytes>;
    default: return <Trouble file={file} title={extension(file.name) ? `${extension(file.name).toUpperCase()} files can't be shown here` : "This file can't be shown here"} />;
  }
}

/** One file, as large as the window, with an email's other files a step away. */
export function Viewer({ files, file, onOpen, onClose }: { files: AttachmentRow[]; file: AttachmentRow; onOpen: (id: string) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const at = files.indexOf(file);
  const kind = previewKind(file.type, file.name);
  const step = (by: 1 | -1) => { const next = files[at + by]; if (next) onOpen(next.id); };

  // The next picture is there by the time you want it.
  const next = files[at + 1];
  useEffect(() => { if (next && previewKind(next.type, next.name) === 'image') new Image().src = `/attachments/${next.id}`; }, [next]);

  const print = () => {
    const pages = box.current?.querySelector<HTMLIFrameElement>('iframe[data-pages]');
    if (pages) return pages.contentWindow?.print();
    if (kind === 'pdf') return printAlone({ src: `/attachments/${file.id}` });
    const text = box.current?.querySelector('[data-text]')?.textContent;
    printAlone({ srcdoc: text ? `<pre style="white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 monospace">${escapeHtml(text)}</pre>`
      : `<style>body{margin:0}img{display:block;margin:auto;max-width:100%;max-height:100vh}</style><img src="/attachments/${file.id}">` });
  };

  const press = (e: React.KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const one = (selector: string) => box.current?.querySelector<HTMLElement>(selector);
    if ((e.metaKey || e.ctrlKey) && (e.key === 'f' || e.key === 'p')) {
      const button = one(e.key === 'f' ? '[data-find]' : '[data-print]');
      if (!button?.checkVisibility()) return;
      e.preventDefault();
      if (button instanceof HTMLInputElement) button.select();
      else button.click();
    }
    if (e.metaKey || e.ctrlKey || e.altKey || target.closest('input, video, audio')) return;
    if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !scrollsSideways(target)) step(e.key === 'ArrowLeft' ? -1 : 1);
    else if ('+=-0'.includes(e.key)) one(`[data-key="${e.key === '=' ? '+' : e.key}"]:not(:disabled)`)?.click();
  };

  const arrow = (by: 1 | -1) => files.length > 1 && (
    <div className={cn('flex items-center px-1 sm:px-3', by < 0 ? '[grid-area:prev]' : '[grid-area:next]')}>
      {/* Turned off this way it keeps the focus, so the keys keep working. */}
      <Tool plain label={by < 0 ? 'Previous file' : 'Next file'} aria-disabled={!files[at + by]} onClick={() => step(by)} className="size-10 rounded-full aria-disabled:opacity-30 sm:bg-muted [&_svg:not([class*='size-'])]:size-5">
        {by < 0 ? <ChevronLeft /> : <ChevronRight />}
      </Tool>
    </div>
  );

  return (
    <Dialog open onOpenChange={(on) => { if (!on) onClose(); }}>
      <DialogContent data-scheme="dark" showCloseButton={false} aria-describedby={undefined}
        ref={box}
        // Always dark, so the file is what you see.
        className="group/viewer inset-0 grid h-dvh w-full max-w-none translate-0 grid-cols-[auto_minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-none border-0 bg-sidebar p-0 pb-(--bar) text-sm text-foreground [grid-template-areas:'head_head_head'_'stage_stage_stage'_'prev_bar_next'] data-[state=open]:zoom-in-100 sm:max-w-none sm:[grid-template-areas:'head_head_head'_'prev_stage_next'_'bar_bar_bar'] print:hidden"
        onOpenAutoFocus={(e) => { e.preventDefault(); box.current?.focus(); }}
        // Back to the file you saw last.
        onCloseAutoFocus={(e) => { e.preventDefault(); document.querySelector<HTMLElement>(`[data-open="${file.id}"]`)?.focus(); }}
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          const first = box.current?.querySelector<HTMLElement>('[data-escape]');
          if (!first) return;
          e.preventDefault();
          first.click();
        }}
        onKeyDown={press}>
        <DialogTitle className="sr-only">{file.name}</DialogTitle>
        <header className="flex min-h-14 items-center gap-1 pt-[env(safe-area-inset-top)] pr-2 pl-4 [grid-area:head]">
          <FileName file={file}>{files.length > 1 && `${at + 1} of ${files.length} · `}{extension(file.name) && `${extension(file.name).toUpperCase()} · `}{fileSize(file.size)}</FileName>
          {['image', 'pdf', 'text', 'office'].includes(kind) && (
            // A spreadsheet has no pages to print.
            <Tool label="Print" data-print onClick={print} className={cn('hidden sm:inline-flex', kind === 'office' && 'sm:hidden sm:group-has-[[data-pages]]/viewer:inline-flex')}><Printer /></Tool>
          )}
          {shownType(file.type, file.name) && (
            <Tool label="Open in a new tab" asChild className="hidden sm:inline-flex"><a href={`/attachments/${file.id}`} target="_blank" rel="noopener noreferrer"><ExternalLink /></a></Tool>
          )}
          <Button asChild variant="secondary" className="max-sm:size-10 max-sm:bg-transparent sm:mx-1.5"><SaveLink {...download(file)}><Download /><span className="max-sm:sr-only">Download</span></SaveLink></Button>
          <DialogClose asChild><Tool plain label="Close"><X /></Tool></DialogClose>
        </header>
        {arrow(-1)}
        <View key={file.id} file={file} box={box} onStep={step} />
        {arrow(1)}
      </DialogContent>
    </Dialog>
  );
}
