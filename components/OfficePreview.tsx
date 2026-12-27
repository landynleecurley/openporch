'use client';

import { useEffect, useState } from 'react';
import type { OfficeResult } from '@/lib/office.worker';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';

const TIME_LIMIT = 15_000;

/** Every file gets the same box, whatever is inside it. Opened large, it fills the window. */
export const SHOWN = 'block h-50 w-full border-b bg-muted in-data-large:h-full in-data-large:border-0';

/** The file is only HTML by now, but it's still a stranger's: no scripts, no network. */
const page = (html: string) => `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'">
<base target="_blank">
<style>
html{color-scheme:light}body{margin:0;padding:20px;background:#fff;color:#1d1f1c;font:14px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
h1,h2,h3{line-height:1.25;margin:1em 0 .4em}h1{font-size:21px}h2{font-size:17px}h3{font-size:15px}
body>:first-child,section>small+*{margin-top:0}p{margin:0 0 .7em}img{max-width:100%;height:auto}
table{border-collapse:collapse;margin:0 0 1em}td,th{border:1px solid #dcdacf;padding:5px 9px;text-align:left;vertical-align:top}
.grid td{white-space:nowrap;max-width:280px;overflow:hidden;text-overflow:ellipsis}.grid tr:first-child{font-weight:600;background:#f6f5ef}
.n{text-align:right!important;font-variant-numeric:tabular-nums}.more,small{color:#62665d}
section{padding:16px 18px;margin:0 0 12px;border:1px solid #dcdacf;border-radius:6px}section small{display:block;margin-bottom:8px}
</style></head><body>${html}</body></html>`;

export function OfficePreview({ file, still, onFail, fallback }: {
  file: AttachmentRow; still: boolean; onFail: (failed: boolean) => void; fallback: (problem: string) => React.ReactNode;
}) {
  const [result, setResult] = useState<OfficeResult | null>(null);

  useEffect(() => {
    let worker: Worker | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const abort = new AbortController();
    const finish = (r: OfficeResult) => {
      clearTimeout(timer);
      worker?.terminate();
      if (abort.signal.aborted) return;
      setResult(r);
      onFail('problem' in r);
    };
    void (async () => {
      try {
        const res = await fetch(`/attachments/${file.id}?download`, { signal: abort.signal });
        if (!res.ok) throw new Error(String(res.status));
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (abort.signal.aborted) return;
        worker = new Worker(new URL('../lib/office.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = (e: MessageEvent<OfficeResult>) => finish(e.data);
        worker.onerror = () => finish({ problem: "This file can't be previewed" });
        timer = setTimeout(() => finish({ problem: 'This file takes too long to preview' }), TIME_LIMIT);
        worker.postMessage(bytes, [bytes.buffer]);
      } catch {
        finish({ problem: "The preview didn't load" });
      }
    })();
    return () => {
      abort.abort();
      clearTimeout(timer);
      worker?.terminate();
    };
  }, [file.id, onFail]);

  if (!result) return <div className={cn(SHOWN, 'grid place-items-center px-5 text-center text-muted-foreground')} role="status">Opening {file.name}…</div>;
  if ('problem' in result) return fallback(result.problem);
  return (
    <iframe
      title={file.name}
      sandbox="allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      scrolling={still ? 'no' : undefined}
      srcDoc={page(result.html)}
      className={cn(SHOWN, 'bg-white')}
    />
  );
}
