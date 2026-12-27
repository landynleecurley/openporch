'use client';

import { useState } from 'react';
import { Download, File as FileIcon, Maximize2, X } from 'lucide-react';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { extension, parseTable, previewKind } from '@/lib/files';
import { fileSize } from '@/lib/text';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { OfficePreview, SHOWN } from './OfficePreview';
import { SaveLink } from './SaveLink';
import { Tool } from './Tool';

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className={cn(SHOWN, 'flex flex-col items-center justify-center gap-2 px-5 py-3.5 text-center text-muted-foreground')}>
      <FileIcon className="size-5.5" />
      <span>{children}</span>
    </div>
  );
}

const cannot = (name: string) => `${extension(name).toUpperCase() || 'File'}: download it to open`;

/** `still` is the thumbnail: it never scrolls. */
function Preview({ file, onFail, still = false }: {
  file: AttachmentRow; onFail: (failed: boolean) => void; still?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const fail = () => setFailed(true);
  const url = `/attachments/${file.id}`;
  if (failed) return <Note>{cannot(file.name)}</Note>;

  switch (previewKind(file.type, file.name)) {
    case 'image':
      return (
        // Private and signed-in only, so not through the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} loading="lazy" onError={fail} className={cn(SHOWN, 'object-contain')}
          // It can fail before React is listening.
          ref={(img) => { if (img?.complete && img.naturalWidth === 0 && img.currentSrc) fail(); }} />
      );
    case 'pdf':
      return <iframe src={`${url}#view=FitH&toolbar=0&navpanes=0${still ? '&scrollbar=0' : ''}`} title={file.name} scrolling={still ? 'no' : undefined} loading="lazy" className={SHOWN} />;
    case 'video':
      return <video src={url} controls playsInline preload="metadata" onError={fail} className={cn(SHOWN, 'bg-black')} aria-label={file.name} />;
    case 'audio':
      return <div className={cn(SHOWN, 'grid place-items-center px-5')}><audio className="w-full" src={url} controls preload="metadata" onError={fail} aria-label={file.name} /></div>;
    case 'table': {
      const [head, ...rows] = parseTable(file.start ?? '');
      if (!head) return <Note>This file is empty</Note>;
      return (
        <div className={cn(SHOWN, 'overflow-auto')} tabIndex={0} role="region" aria-label={`Start of ${file.name}`}>
          <table className="w-full bg-background [&_:is(th,td)]:max-w-65 [&_:is(th,td)]:truncate [&_:is(th,td)]:px-3.5 [&_:is(th,td)]:py-1.5 [&_:is(th,td)]:text-left">
            <thead className="sticky top-0 bg-muted"><tr>{head.map((c, i) => <th key={i} scope="col" className="font-medium">{c}</th>)}</tr></thead>
            <tbody className="divide-y">{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
    case 'text':
      if (!file.start) return <Note>This file is empty</Note>;
      return <pre className={cn(SHOWN, 'overflow-auto bg-background px-3.5 py-3 font-mono text-[13px]/normal whitespace-pre-wrap wrap-anywhere')} tabIndex={0} role="region" aria-label={`Start of ${file.name}`}>{file.start}</pre>;
    case 'office':
      return <OfficePreview file={file} still={still} onFail={onFail} fallback={(problem) => <Note>{problem}. Download it to open.</Note>} />;
    default:
      return <Note>{cannot(file.name)}</Note>;
  }
}

/** `inBody` files already show inside the email, so their card only says so. */
export function Attachment({ file, inBody }: { file: AttachmentRow; inBody: boolean }) {
  const [open, setOpen] = useState(false);
  /** An office file that turned out to be damaged or locked. */
  const [broken, setBroken] = useState(false);
  const kind = previewKind(file.type, file.name);
  const canOpen = file.saved && kind !== 'none' && kind !== 'audio';
  const about = `${kind === 'office' && !broken ? 'Simplified preview, ' : ''}${fileSize(file.size)}`;
  const download = (
    <Tool plain asChild label={`Download ${file.name}`} className="print:hidden"><SaveLink href={`/attachments/${file.id}?download`} name={file.name} type={file.type}><Download /></SaveLink></Tool>
  );
  const name = (small: string) => (
    <div className="mr-2 min-w-0 flex-1">
      <span className="block truncate" title={file.name}>{file.name}</span>
      {small && <small className="block truncate text-xs text-muted-foreground">{small}</small>}
    </div>
  );

  return (
    <li className="min-w-0 overflow-hidden rounded-lg border">
      {!file.saved ? <Note>Too big to save here. It is in your backup mailbox.</Note>
        : inBody ? <Note>Shown in the email above</Note>
          : !canOpen || kind === 'video' ? <Preview file={file} onFail={setBroken} />
            : (
              <div className="relative">
                <div inert className="*:overflow-hidden"><Preview file={file} onFail={setBroken} still /></div>
                {/* The button below does the same for keyboards and screen readers. */}
                {!broken && <button type="button" tabIndex={-1} aria-hidden title="Open large" className="absolute inset-0 w-full" onClick={() => setOpen(true)} />}
              </div>
            )}
      <div className="flex h-14 items-center pr-1.5 pl-3.5">
        {name(file.saved ? (inBody ? fileSize(file.size) : about) : '')}
        {canOpen && !broken && <Tool plain label={`Open ${file.name} large`} className="print:hidden" onClick={() => setOpen(true)}><Maximize2 /></Tool>}
        {file.saved && download}
      </div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-large showCloseButton={false} aria-describedby={undefined} className="flex h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0 text-sm sm:max-w-[min(62.5rem,calc(100vw-2rem))]">
          <DialogTitle className="sr-only">{file.name}</DialogTitle>
          <div className="flex h-14 shrink-0 items-center border-b pr-1.5 pl-3.5">
            {name(about)}
            {download}
            <DialogClose asChild><Tool plain label="Close"><X /></Tool></DialogClose>
          </div>
          <div className="min-h-0 flex-1"><Preview file={file} onFail={setBroken} /></div>
        </DialogContent>
      </Dialog>
    </li>
  );
}
