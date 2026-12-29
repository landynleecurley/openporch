'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { PDFPageProxy } from 'pdfjs-dist';
import { Music, Play } from 'lucide-react';
import { extension, parseTable, previewKind } from '@/lib/files';
import type { OfficeResult } from '@/lib/office.worker';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { convert, thumbPage } from './convert';
import { download, fileIcon } from './parts';
import { loadPdf } from './pdf';

/* The small picture of a file in an email. It never scrolls. */

/** Shows twice as much at half the size, so it looks like a page. */
const PAGE = 'block size-[200%] origin-top-left scale-50 overflow-hidden';

export function Note({ icon: Icon, children }: { icon: React.ElementType; children: React.ReactNode }) {
  return (
    <div className="flex size-full flex-col items-center justify-center gap-1.5 px-3 text-center text-xs text-muted-foreground">
      <Icon className="size-5.5" />
      <span className="line-clamp-3">{children}</span>
    </div>
  );
}

/** Gets a file and does something with it, unless it's gone by then. */
function useLoaded(file: AttachmentRow, use: (bytes: Uint8Array, stop: AbortSignal) => Promise<void>, onFail: () => void) {
  const run = useEffectEvent(use);
  const fail = useEffectEvent(onFail);
  useEffect(() => {
    const stop = new AbortController();
    fetch(download(file).href, { signal: stop.signal })
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
      .then((data) => run(new Uint8Array(data), stop.signal))
      .catch(() => { if (!stop.signal.aborted) fail(); });
    return () => stop.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- A file never changes.
  }, [file.id]);
}

function PdfThumb({ file, onFail }: { file: AttachmentRow; onFail: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLoaded(file, async (bytes, stop) => {
    const { open } = await loadPdf();
    const task = open(bytes);
    try {
      // A locked file shows its icon. The password is asked for when you open it.
      const page = await new Promise<PDFPageProxy>((done, failed) => {
        task.onPassword = () => failed(new Error('Locked'));
        task.promise.then((doc) => doc.getPage(1)).then(done, failed);
      });
      if (stop.aborted || !canvas.current) return;
      const viewport = page.getViewport({ scale: 480 / page.getViewport({ scale: 1 }).width });
      Object.assign(canvas.current, { width: viewport.width, height: viewport.height });
      await page.render({ canvas: canvas.current, viewport }).promise;
    } finally {
      void task.destroy();
    }
  }, onFail);
  return <canvas ref={canvas} role="img" aria-label={file.name} width={480} height={0} className="block h-auto w-full bg-white" />;
}

function OfficeThumb({ file, onFail }: { file: AttachmentRow; onFail: () => void }) {
  const [result, setResult] = useState<OfficeResult | null>(null);
  useLoaded(file, async (bytes, stop) => {
    const next = await convert(bytes, stop);
    if ('problem' in next) throw new Error(next.problem);
    if (!stop.aborted) setResult(next);
  }, onFail);
  if (!result || 'problem' in result) return null;
  if ('sheets' in result) return <Table rows={(result.sheets.find((s) => s.rows.length)?.rows ?? []).slice(0, 12)} />;
  return <iframe title={file.name} sandbox="" referrerPolicy="no-referrer" scrolling="no" srcDoc={thumbPage(result.html)} className="block size-full bg-white" />;
}

const Table = ({ rows }: { rows: string[][] }) => (
  <div className={cn(PAGE, 'bg-background text-sm')}>
    <table className="[&_td]:max-w-65 [&_td]:truncate [&_td]:border-r [&_td]:px-3 [&_td]:py-1.5">
      <tbody className="divide-y">{rows.map((r, i) => <tr key={i} className="first:bg-muted first:font-medium">{r.slice(0, 8).map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
    </table>
  </div>
);

export function Thumb({ file }: { file: AttachmentRow }) {
  const [failed, setFailed] = useState(false);
  const fail = () => setFailed(true);
  const url = `/attachments/${file.id}`;
  const kind = previewKind(file.type, file.name);
  const plain = <Note icon={fileIcon(file)}>{extension(file.name).toUpperCase() || 'File'}</Note>;
  if (failed) return plain;

  switch (kind) {
    case 'image':
      return (
        // Private and signed-in only, so not through the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} loading="lazy" onError={fail} className="size-full object-cover"
          // It can fail before React is listening.
          ref={(img) => { if (img?.complete && img.naturalWidth === 0 && img.currentSrc) fail(); }} />
      );
    case 'pdf': return <PdfThumb file={file} onFail={fail} />;
    case 'video':
      return (
        <>
          <video src={`${url}#t=0.1`} muted playsInline preload="metadata" onError={fail} className="size-full bg-black object-cover" aria-label={file.name} />
          <span className="absolute inset-0 m-auto grid size-9 place-items-center rounded-full bg-black/60 text-white"><Play className="size-4 fill-current" /></span>
        </>
      );
    case 'audio': return <Note icon={Music}>Listen</Note>;
    case 'table': return file.start ? <Table rows={parseTable(file.start)} /> : plain;
    case 'text': return file.start ? <pre className={cn(PAGE, 'bg-background px-3.5 py-3 font-mono text-[13px]/normal whitespace-pre-wrap wrap-anywhere')}>{file.start}</pre> : plain;
    case 'office': return <OfficeThumb file={file} onFail={fail} />;
    default: return plain;
  }
}
