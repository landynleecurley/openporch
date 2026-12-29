'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Sheet } from '@/lib/files';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Bar, Stage, Trouble } from './parts';

const ROW = 28;
/** Room for the row numbers. */
const SIDE = 52;
const NUMBER = /^[-+(]?[$€£¥]?\s?-?[\d.,\s]*\d[\d.,\s]*[%)]?$/;

/** A, B, … Z, AA, AB, like Excel. */
const letters = (n: number): string => (n < 26 ? '' : letters(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));

/** Only the cells you can see are really there, so a long sheet scrolls as easily as a short one. */
export function SheetView({ file, sheets }: { file: AttachmentRow; sheets: Sheet[] }) {
  const [open, setOpen] = useState(0);
  const sheet = sheets[open];
  if (!sheets.some((s) => s.rows.length)) return <Trouble file={file} title="This file is empty">There is nothing in it to show.</Trouble>;
  return (
    <>
      <Grid key={open} sheet={sheet} label={sheets.length > 1 ? sheet.name : file.name} />
      <Bar className="gap-3 px-3 sm:justify-between">
        {sheets.length > 1 ? (
          <div role="group" aria-label="Sheets" className="flex min-w-0 gap-1 overflow-x-auto py-1 [scrollbar-width:none]">
            {sheets.map((s, i) => (
              <button key={i} type="button" aria-pressed={i === open} onClick={(e) => { setOpen(i); e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }}
                className="h-8 shrink-0 rounded-md px-3 whitespace-nowrap outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:bg-accent aria-pressed:font-medium aria-pressed:text-foreground">{s.name}</button>
            ))}
          </div>
        ) : <span className="max-sm:hidden" />}
        <span className={cn('shrink-0 text-xs', sheets.length > 1 && !sheet.cut && 'max-sm:hidden')}>
          {sheet.cut && 'First '}{sheet.rows.length.toLocaleString('en-US')} {sheet.rows.length === 1 ? 'row' : 'rows'}{sheet.cut && '. Download it to see the rest.'}
        </span>
      </Bar>
    </>
  );
}

function Grid({ sheet: { rows, widths, merges }, label }: { sheet: Sheet; label: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, left: 0, width: 0, height: 0 });
  /** The cell you clicked, to read all of it. */
  const [picked, setPicked] = useState<[row: number, col: number] | null>(null);
  const lefts = useMemo(() => widths.reduce((all, w) => [...all, all.at(-1)! + w], [0]), [widths]);
  const merged = useMemo(() => new Map(merges.map((m) => [`${m.row},${m.col}`, m])), [merges]);

  useLayoutEffect(() => {
    const el = box.current!;
    const look = () => setView({ top: el.scrollTop, left: el.scrollLeft, width: el.clientWidth, height: el.clientHeight });
    const watch = new ResizeObserver(look);
    watch.observe(el);
    el.addEventListener('scroll', look, { passive: true });
    return () => { watch.disconnect(); el.removeEventListener('scroll', look); };
  }, []);

  const from = Math.max(0, Math.floor(view.top / ROW) - 6);
  const to = Math.min(rows.length, Math.ceil((view.top + view.height) / ROW) + 6);
  const inView = (c: number, wide = 1) => lefts[Math.min(c + wide, widths.length)] > view.left - 200 && lefts[c] < view.left + view.width + 200;
  const cols = widths.map((_, c) => c).filter((c) => inView(c));
  // A merged cell can start above or left of what you see and still reach into it.
  const reach = merges.filter((m) => m.row < to && m.row + m.rows > from && m.col < widths.length && inView(m.col, m.cols));
  const shown = [...new Set([...Array.from({ length: Math.max(0, to - from) }, (_, i) => from + i), ...reach.map((m) => m.row).filter((r) => r < rows.length)])].sort((a, b) => a - b);
  const all = picked && rows[picked[0]]?.[picked[1]];

  return (
    <Stage data-scheme="light" className="flex flex-col bg-background text-[13px] text-foreground">
      {picked && (
        <div className="flex shrink-0 items-start gap-3 border-b bg-muted px-3 py-1.5">
          <span className="w-10 shrink-0 text-muted-foreground">{letters(picked[1])}{picked[0] + 1}</span>
          <span className="max-h-24 min-h-5 min-w-0 flex-1 overflow-y-auto whitespace-pre-wrap wrap-anywhere select-text" role="status">{all}</span>
        </div>
      )}
      <div ref={box} data-sheet role="table" aria-label={label} aria-rowcount={rows.length} aria-colcount={widths.length} tabIndex={0} className="min-h-0 flex-1 overflow-auto overscroll-contain outline-none">
        <div className="relative" style={{ width: SIDE + lefts.at(-1)!, height: ROW * (rows.length + 1) }}>
          <div role="row" className="sticky top-0 z-20 h-7 border-b bg-muted text-xs/7 text-muted-foreground">
            <div className="sticky left-0 z-10 h-full border-r bg-muted" style={{ width: SIDE }} />
            {cols.map((c) => <div key={c} role="columnheader" className="absolute top-0 h-full border-r text-center" style={{ left: SIDE + lefts[c], width: widths[c] }}>{letters(c)}</div>)}
          </div>
          {/* The lines between columns, all the way down. */}
          {cols.map((c) => <div key={c} className="absolute bottom-0 border-r" style={{ top: ROW, left: SIDE + lefts[c], width: widths[c] }} />)}
          {shown.map((r) => {
            const starts = reach.filter((m) => m.row === r).map((m) => m.col);
            return (
              <div key={r} role="row" aria-rowindex={r + 1} className="absolute left-0 h-7 w-full border-b" style={{ top: ROW * (r + 1) }}>
                <div role="rowheader" className="sticky left-0 z-10 h-full border-r bg-muted text-center text-xs/7 text-muted-foreground" style={{ width: SIDE }}>{r + 1}</div>
                {[...new Set([...(r >= from ? cols : []), ...starts])].map((c) => {
                  const m = merged.get(`${r},${c}`);
                  const text = rows[r][c] ?? '';
                  if (!text && !m) return null;
                  const width = m ? lefts[Math.min(c + m.cols, widths.length)] - lefts[c] : widths[c];
                  return (
                    <div key={c} role="cell" aria-colindex={c + 1} onClick={() => setPicked([r, c])}
                      className={cn('absolute top-0 h-[27px] truncate px-2 leading-[27px]', NUMBER.test(text) && 'text-right tabular-nums', m && 'z-5 border-r bg-background text-center')}
                      style={{ left: SIDE + lefts[c], width, ...(m && { height: ROW * m.rows - 1, lineHeight: `${ROW * m.rows - 1}px` }) }}>{text}</div>
                  );
                })}
              </div>
            );
          })}
          {picked && <div className="pointer-events-none absolute z-5 border-2 border-primary" style={{ top: ROW * (picked[0] + 1) - 1, height: ROW + 1, left: SIDE + lefts[picked[1]] - 1, width: widths[picked[1]] + 1 }} />}
        </div>
      </div>
    </Stage>
  );
}
