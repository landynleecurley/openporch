'use client';

import { useState } from 'react';
import { ChevronLeft, ChevronRight, Download, File as FileIcon, FileSpreadsheet, FileText, Film, FolderDown, Image as ImageIcon, Music, Paperclip, Play, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { type PreviewKind, extension, parseTable, previewKind } from '@/lib/files';
import { fileSize } from '@/lib/text';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useMail } from './Mail';
import { OfficePreview } from './OfficePreview';
import { SaveLink, inApplesApp, shareFiles } from './SaveLink';
import { Tool } from './Tool';

/** A thumbnail shows twice as much at half the size, so it looks like a page. */
const PAGE = 'block size-full in-data-still:size-[200%] in-data-still:origin-top-left in-data-still:scale-50 in-data-still:overflow-hidden';

function Note({ icon: Icon = FileIcon, children }: { icon?: typeof FileIcon; children: React.ReactNode }) {
  return (
    <div className="flex size-full flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-muted-foreground in-data-large:text-sm">
      <Icon className="size-5.5" />
      <span className="line-clamp-3">{children}</span>
    </div>
  );
}

const cannot = (name: string) => `${extension(name).toUpperCase() || 'File'}: download it to open`;

/** `still` is the thumbnail: it never scrolls. */
function Preview({ file, onFail, still = false }: { file: AttachmentRow; onFail: () => void; still?: boolean }) {
  const [failed, setFailed] = useState(false);
  const fail = () => { setFailed(true); onFail(); };
  const url = `/attachments/${file.id}`;
  if (failed) return <Note>{cannot(file.name)}</Note>;

  switch (previewKind(file.type, file.name)) {
    case 'image':
      return (
        // Private and signed-in only, so not through the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} loading="lazy" onError={fail} className={cn('size-full', still ? 'object-cover' : 'object-contain')}
          // It can fail before React is listening.
          ref={(img) => { if (img?.complete && img.naturalWidth === 0 && img.currentSrc) fail(); }} />
      );
    case 'pdf':
      return <iframe src={`${url}#view=FitH&toolbar=0&navpanes=0${still ? '&scrollbar=0' : ''}`} title={file.name} scrolling={still ? 'no' : undefined} loading="lazy" className="block size-full" />;
    case 'video':
      return still ? (
        <>
          <video src={`${url}#t=0.1`} muted playsInline preload="metadata" onError={fail} className="size-full bg-black object-cover" aria-label={file.name} />
          <span className="absolute inset-0 m-auto grid size-9 place-items-center rounded-full bg-black/60 text-white"><Play className="size-4 fill-current" /></span>
        </>
      ) : <video src={url} controls playsInline preload="metadata" onError={fail} className="size-full bg-black" aria-label={file.name} />;
    case 'audio':
      return still ? <Note icon={Music}>Listen</Note>
        : <div className="grid size-full place-items-center px-5"><audio className="w-full max-w-md" src={url} controls preload="metadata" onError={fail} aria-label={file.name} /></div>;
    case 'table': {
      const [head, ...rows] = parseTable(file.start ?? '');
      if (!head) return <Note>This file is empty</Note>;
      return (
        <div className={cn(PAGE, 'overflow-auto text-sm')} tabIndex={0} role="region" aria-label={`Start of ${file.name}`}>
          <table className="w-full bg-background [&_:is(th,td)]:max-w-65 [&_:is(th,td)]:truncate [&_:is(th,td)]:px-3.5 [&_:is(th,td)]:py-1.5 [&_:is(th,td)]:text-left">
            <thead className="sticky top-0 bg-muted"><tr>{head.map((c, i) => <th key={i} scope="col" className="font-medium">{c}</th>)}</tr></thead>
            <tbody className="divide-y">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
    case 'text':
      if (!file.start) return <Note>This file is empty</Note>;
      return <pre className={cn(PAGE, 'overflow-auto bg-background px-3.5 py-3 font-mono text-[13px]/normal whitespace-pre-wrap wrap-anywhere')} tabIndex={0} role="region" aria-label={`Start of ${file.name}`}>{file.start}</pre>;
    case 'office':
      return <OfficePreview file={file} still={still} onFail={onFail} fallback={(problem) => <Note>{problem}. Download it to open.</Note>} />;
    default:
      return <Note>{cannot(file.name)}</Note>;
  }
}

const ICONS: Record<PreviewKind, typeof FileIcon> = {
  image: ImageIcon, pdf: FileText, video: Film, audio: Music, table: FileSpreadsheet, text: FileText, office: FileText, none: FileIcon,
};

/** The end of a long name says what it is, so only the middle goes. */
function Name({ file, children }: { file: AttachmentRow; children?: React.ReactNode }) {
  const end = extension(file.name) ? file.name.lastIndexOf('.') : file.name.length;
  const Icon = /\.(xl\w+|ods)$/i.test(file.name) ? FileSpreadsheet : ICONS[previewKind(file.type, file.name)];
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <Icon className="size-4 shrink-0 text-muted-foreground in-[li]:hidden @lg:in-[li]:block" />
      <div className="min-w-0">
        <span className="flex" title={file.name}><span className="truncate">{file.name.slice(0, end)}</span><span className="shrink-0">{file.name.slice(end)}</span></span>
        <small className="block truncate text-xs text-muted-foreground">{children ?? fileSize(file.size)}</small>
      </div>
    </div>
  );
}

const Save = ({ file, small }: { file: AttachmentRow; small?: boolean }) => (
  <Tool plain asChild size={small ? 'icon-sm' : 'icon'} label={`Download ${file.name}`} className="shrink-0 print:hidden">
    <SaveLink href={`/attachments/${file.id}?download`} name={file.name} type={file.type}><Download /></SaveLink>
  </Tool>
);

/** An email's files, all the same size. Opening one shows it large, with the others a step away. */
export function Attachments({ files, subject }: { files: AttachmentRow[]; subject: string }) {
  const { toast } = useMail();
  const [openId, setOpenId] = useState<string | null>(null);
  /** Ones that turned out to be damaged or locked. */
  const [broken, setBroken] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const saved = files.filter((f) => f.saved);
  const large = saved.filter((f) => previewKind(f.type, f.name) !== 'none' && (!broken.includes(f.id) || f.id === openId));
  const at = large.findIndex((f) => f.id === openId);
  const open = large[at];
  const step = (by: number) => setOpenId(large[(at + by + large.length) % large.length].id);

  const downloadAll = async () => {
    setBusy(true);
    try {
      const data = await Promise.all(saved.map(async (f) => {
        const res = await fetch(`/attachments/${f.id}?download`);
        if (!res.ok) throw new Error(String(res.status));
        return new Uint8Array(await res.arrayBuffer());
      }));
      if (inApplesApp()) return await shareFiles(saved.map((f, i) => new File([data[i]], f.name, { type: f.type })), toast);
      const { zipSync } = await import('fflate');
      const inside: Record<string, Uint8Array> = {};
      saved.forEach((f, i) => {
        const end = extension(f.name) ? f.name.lastIndexOf('.') : f.name.length;
        // A slash would make a folder.
        const name = (n: number) => `${f.name.slice(0, end)}${n > 1 ? ` (${n})` : ''}${f.name.slice(end)}`.replace(/[/\\]/g, '-');
        let n = 1;
        while (Object.hasOwn(inside, name(n))) n++;
        inside[name(n)] = data[i];
      });
      // Pictures and documents are compressed already.
      const url = URL.createObjectURL(new Blob([zipSync(inside, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `${subject.replace(/[/\\:]/g, '-').slice(0, 60).trim() || 'Email'} - files.zip` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast({ text: "Those didn't download. Try again.", bad: true });
    } finally {
      setBusy(false);
    }
  };

  if (files.length === 0) return null;
  return (
    <section className="mt-5 text-sm" aria-label="Attachments">
      <div className="mb-2.5 flex min-h-8 items-center gap-2 text-muted-foreground">
        <Paperclip className="size-4" />
        <span className="whitespace-nowrap"><span className="font-medium text-foreground">{files.length === 1 ? '1 attachment' : `${files.length} attachments`}</span> · {fileSize(files.reduce((n, f) => n + f.size, 0))}</span>
        {saved.length > 1 && <Button type="button" variant="ghost" size="sm" className="-mr-2 ml-auto print:hidden" disabled={busy} onClick={() => void downloadAll()}><FolderDown />{busy ? 'Getting them…' : 'Download all'}</Button>}
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.25rem),1fr))] gap-3 @lg:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))]">
        {files.map((f) => (
          <li key={f.id} className="min-w-0 overflow-hidden rounded-lg border bg-card has-[[data-open]:hover]:border-ring/50 has-[[data-open]:hover]:shadow-sm">
            <div data-still className="relative h-32 overflow-hidden border-b bg-muted">
              {f.saved ? <div inert className="size-full"><Preview file={f} still onFail={() => setBroken((all) => [...all, f.id])} /></div>
                : <Note>Too big to save here. It is in your backup mailbox.</Note>}
              {f.saved && previewKind(f.type, f.name) !== 'none' && !broken.includes(f.id) && (
                <button type="button" data-open aria-label={`Open ${f.name} large`} onClick={() => setOpenId(f.id)}
                  className="absolute inset-0 w-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" />
              )}
            </div>
            <div className="flex h-13 items-center gap-1 pr-1 pl-3 text-[13px]">
              <Name file={f} />
              {f.saved && <Save file={f} small />}
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!open} onOpenChange={(on) => { if (!on) setOpenId(null); }}>
        {open && (
          <DialogContent data-large showCloseButton={false} aria-describedby={undefined}
            className="flex h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 text-sm max-sm:h-dvh max-sm:max-w-none max-sm:rounded-none max-sm:border-0 max-sm:pt-[env(safe-area-inset-top)] sm:max-w-[min(62.5rem,calc(100vw-2rem))]"
            onKeyDown={(e) => {
              if (large.length < 2 || (e.target as HTMLElement).closest('video, audio')) return;
              if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') step(e.key === 'ArrowLeft' ? -1 : 1);
            }}>
            <DialogTitle className="sr-only">{open.name}</DialogTitle>
            <div className="flex h-14 shrink-0 items-center gap-0.5 border-b pr-1.5 pl-4">
              <Name file={open}>{previewKind(open.type, open.name) === 'office' && !broken.includes(open.id) && 'Simplified preview, '}{fileSize(open.size)}</Name>
              {large.length > 1 && (
                <>
                  <Tool plain label="Previous file" onClick={() => step(-1)}><ChevronLeft /></Tool>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{at + 1} of {large.length}</span>
                  <Tool plain label="Next file" onClick={() => step(1)}><ChevronRight /></Tool>
                </>
              )}
              <Save file={open} />
              <DialogClose asChild><Tool plain label="Close"><X /></Tool></DialogClose>
            </div>
            <div className="relative min-h-0 flex-1 bg-muted"><Preview key={open.id} file={open} onFail={() => setBroken((all) => [...all, open.id])} /></div>
          </DialogContent>
        )}
      </Dialog>
    </section>
  );
}
