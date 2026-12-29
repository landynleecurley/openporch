'use client';

import { useEffect, useState } from 'react';
import type { OfficeResult } from '@/lib/office.worker';
import type { AttachmentRow } from '@/lib/types';
import { type Pages, convert, drawPages, emptyPages, simplePage } from './convert';
import { PagesView } from './PagesView';
import { Opening, Trouble } from './parts';
import { SheetView } from './SheetView';

/** Word files and slides as real pages, spreadsheets as sheets, and the rest as plain text and pictures. */
export function OfficeView({ file, bytes, onStep }: { file: AttachmentRow; bytes: Uint8Array<ArrayBuffer>; onStep: (by: 1 | -1) => void }) {
  const [result, setResult] = useState<OfficeResult | Pages | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    let close: (() => void) | undefined;
    void (async () => {
      const pages = await drawPages(file.name, file.type, bytes).catch((err) => { console.error(err); return null; });
      close = pages?.close;
      if (stop.signal.aborted) return close?.();
      // The plain version reads some files the other can't, and says what's wrong with the rest.
      const next = pages?.pages.length ? pages : await convert(bytes, stop.signal);
      if (!stop.signal.aborted) setResult(next);
    })();
    return () => { stop.abort(); close?.(); };
  }, [file.name, file.type, bytes]);

  if (!result) return <Opening />;
  if ('problem' in result) return <Trouble file={file} title={result.problem} />;
  if ('sheets' in result) return <SheetView file={file} sheets={result.sheets} />;
  if ('html' in result) return <PagesView title={file.name} srcDoc={simplePage(result.html)} note="Simplified preview" onStep={onStep} />;
  return <PagesView title={file.name} srcDoc={emptyPages} pages={result.pages} name={result.name} onStep={onStep} />;
}
