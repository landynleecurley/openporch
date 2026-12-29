'use client';

import { createElement, useEffect, useState } from 'react';
import { Download, File as FileIcon, FileSpreadsheet, FileText, Film, Image as ImageIcon, LoaderCircle, Minus, Music, Plus, Presentation, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { type PreviewKind, extension, previewKind } from '@/lib/files';
import { fileSize } from '@/lib/text';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { SaveLink } from '../SaveLink';
import { Tool } from '../Tool';

/* The pieces every kind of file shares. */

const ICONS: Record<PreviewKind, typeof FileIcon> = {
  image: ImageIcon, pdf: FileText, video: Film, audio: Music, table: FileSpreadsheet, text: FileText, office: FileText, none: FileIcon,
};
export const fileIcon = (file: AttachmentRow) =>
  /\.(xl\w+|ods|numbers)$/i.test(file.name) ? FileSpreadsheet : /\.(pp\w+|odp|key)$/i.test(file.name) ? Presentation : ICONS[previewKind(file.type, file.name)];

const TypeIcon = ({ file, className }: { file: AttachmentRow; className: string }) => createElement(fileIcon(file), { className });

/** The end of a long name says what it is, so only the middle goes. */
export function FileName({ file, children }: { file: AttachmentRow; children?: React.ReactNode }) {
  const end = extension(file.name) ? file.name.lastIndexOf('.') : file.name.length;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <TypeIcon file={file} className="size-4 shrink-0 text-muted-foreground in-[li]:hidden @lg:in-[li]:block" />
      <div className="min-w-0">
        <span className="flex" title={file.name}><span className="truncate">{file.name.slice(0, end)}</span><span className="shrink-0">{file.name.slice(end)}</span></span>
        <small className="block truncate text-xs text-muted-foreground">{children ?? fileSize(file.size)}</small>
      </div>
    </div>
  );
}

export const download = (file: AttachmentRow) => ({ href: `/attachments/${file.id}?download`, name: file.name, type: file.type });

/** Where a file goes, and the row of buttons under it. */
export const Stage = ({ className, ...props }: React.ComponentProps<'div'>) => <div className={cn('relative min-h-0 min-w-0 [grid-area:stage]', className)} {...props} />;
export const Bar = ({ className, ...props }: React.ComponentProps<'div'>) => (
  <div className={cn('flex h-12 min-w-0 items-center justify-center gap-1 text-sm text-muted-foreground tabular-nums [grid-area:bar] sm:gap-4', className)} {...props} />
);

export function Opening() {
  return (
    <Stage className="grid place-items-center" role="status">
      {/* Most files open before you could read this. */}
      <span className="flex animate-in items-center gap-2 text-sm text-muted-foreground delay-300 duration-300 fill-mode-both fade-in"><LoaderCircle className="size-4 animate-spin" />Opening…</span>
    </Stage>
  );
}

/** Instead of a file that can't be shown. */
export function Trouble({ file, title, children, again }: { file: AttachmentRow; title: string; children?: React.ReactNode; again?: () => void }) {
  return (
    <Stage className="grid place-items-center p-6">
      <div className="flex max-w-sm flex-col items-center gap-1.5 text-center text-sm text-muted-foreground" role="status">
        <span className="mb-2 grid size-14 place-items-center rounded-xl bg-muted text-foreground"><TypeIcon file={file} className="size-6" /></span>
        <h2 className="text-base font-medium text-balance text-foreground">{title}</h2>
        <p className="text-pretty">{children ?? 'Download it to open it in another app.'}</p>
        <div className="mt-3 flex gap-2">
          {again && <Button type="button" onClick={again}><RotateCw />Try again</Button>}
          <Button asChild variant={again ? 'secondary' : 'default'}><SaveLink {...download(file)}><Download />Download</SaveLink></Button>
        </div>
      </div>
    </Stage>
  );
}
export const Damaged = ({ file }: { file: AttachmentRow }) => <Trouble file={file} title="This file can't be shown">It may be damaged, or a kind your browser doesn&apos;t know. You can still download it.</Trouble>;

/** Gets a file, then shows it. */
export function WithBytes({ file, children }: { file: AttachmentRow; children: (bytes: Uint8Array<ArrayBuffer>) => React.ReactNode }) {
  const [got, setGot] = useState<Uint8Array<ArrayBuffer> | 'failed' | null>(null);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    const stop = new AbortController();
    fetch(download(file).href, { signal: stop.signal })
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
      .then((data) => setGot(new Uint8Array(data)))
      .catch(() => { if (!stop.signal.aborted) setGot('failed'); });
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- A file never changes.
  }, [file.id, tries]);

  if (!got) return <Opening />;
  if (got === 'failed') return <Trouble file={file} title="The file didn't load" again={() => { setGot(null); setTries(tries + 1); }}>Check your connection, then try again.</Trouble>;
  return children(got);
}

const STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
export const clampZoom = (scale: number) => Math.min(Math.max(scale, STEPS[0]), STEPS.at(-1)!);

export function Zoom({ scale, fitted, onZoom, onFit }: { scale: number; fitted: boolean; onZoom: (scale: number) => void; onFit: () => void }) {
  return (
    <div role="group" aria-label="Size" className="flex items-center">
      <Tool label="Zoom out" keys="-" disabled={scale <= STEPS[0]} onClick={() => onZoom(STEPS.findLast((s) => s < scale - 0.01) ?? STEPS[0])}><Minus /></Tool>
      <Tool label={fitted ? 'Actual size' : 'Fit to the window'} keys="0" className="w-13 text-sm font-normal max-md:w-12" onClick={() => (fitted ? onZoom(1) : onFit())}>{Math.round(scale * 100)}%</Tool>
      <Tool label="Zoom in" keys="+" disabled={scale >= STEPS.at(-1)!} onClick={() => onZoom(STEPS.find((s) => s > scale + 0.01) ?? STEPS.at(-1)!)}><Plus /></Tool>
    </div>
  );
}

/** Which page you're on. Typing another goes there. */
export function Page({ page, pages, name = 'Page', onGo }: { page: number; pages: number; name?: string; onGo: (page: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <form className="flex items-center gap-1.5 whitespace-nowrap" onSubmit={(e) => {
      e.preventDefault();
      const to = Math.min(Math.max(Math.round(Number(typed)), 1), pages);
      if (typed && to) onGo(to);
      setTyped(null);
    }}>
      <label className="flex items-center gap-1.5"><span className="max-sm:sr-only">{name}</span>
        <Input inputMode="numeric" className="h-7 w-10 px-1 text-center text-foreground max-md:h-8" value={typed ?? page} onFocus={(e) => e.target.select()} onChange={(e) => setTyped(e.target.value)} onBlur={() => setTyped(null)} /></label>
      of {pages}
    </form>
  );
}
