'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { extension } from '@/lib/files';
import type { AttachmentRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { type Point, onGestures, resizeAround } from './gestures';
import { Bar, Damaged, Opening, Stage, Zoom, clampZoom } from './parts';

type Size = { width: number; height: number };

export function ImageView({ file }: { file: AttachmentRow }) {
  const box = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const [failed, setFailed] = useState(false);
  const [real, setReal] = useState<Size | null>(null);
  const [room, setRoom] = useState<Size>({ width: 0, height: 0 });
  /** Null follows the window. */
  const [zoom, setZoom] = useState<number | null>(null);
  const svg = extension(file.name) === 'svg' || file.type.startsWith('image/svg');
  // A drawing stays sharp at any size. A small photo doesn't, so it isn't blown up.
  const fit = real ? Math.min(svg ? 8 : 1, room.width / real.width, room.height / real.height) : 1;
  const scale = zoom ?? fit;

  const zoomTo = (to: number | null, at?: Point) => {
    if (!box.current || !img.current) return;
    const r = box.current.getBoundingClientRect();
    resizeAround(box.current, img.current, at ?? { x: r.left + r.width / 2, y: r.top + r.height / 2 },
      () => flushSync(() => setZoom(to === null || Math.abs(to - fit) < 0.005 ? null : clampZoom(to))));
  };
  const pinch = useEffectEvent((by: number, at: Point) => zoomTo(Math.max(scale * by, Math.min(fit, 1)), at));

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setRoom({ width: el.clientWidth, height: el.clientHeight }));
    watch.observe(el);
    const stop = onGestures(el, { zoom: pinch });
    return () => { watch.disconnect(); stop(); };
  }, []);

  /** Dragging with a mouse moves around in it. A finger does that by itself. */
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (e.pointerType !== 'mouse' || e.button !== 0 || zoom === null || e.target !== img.current) return;
    e.preventDefault();
    const from = { x: el.scrollLeft + e.clientX, y: el.scrollTop + e.clientY };
    const move = (m: PointerEvent) => el.scrollTo({ left: from.x - m.clientX, top: from.y - m.clientY, behavior: 'instant' });
    el.setPointerCapture(e.pointerId);
    el.addEventListener('pointermove', move);
    el.addEventListener('lostpointercapture', () => el.removeEventListener('pointermove', move), { once: true });
  };

  if (failed) return <Damaged file={file} />;
  return (
    <>
      {!real && <Opening />}
      <Stage>
        <div ref={box} className={cn('absolute inset-0 flex touch-pan-x touch-pan-y overflow-auto overscroll-contain', zoom === null && 'overflow-hidden')}
          onPointerDown={drag}
          onDoubleClick={(e) => zoomTo(zoom === null ? Math.max(1, fit * 2.5) : null, { x: e.clientX, y: e.clientY })}>
          {/* Private and signed-in only, so not through the image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={img} src={`/attachments/${file.id}`} alt={file.name} draggable={false}
            onError={() => setFailed(true)}
            // A drawing may not say how big it is.
            onLoad={(e) => setReal({ width: e.currentTarget.naturalWidth || 800, height: e.currentTarget.naturalHeight || 800 })}
            className={cn('m-auto block max-w-none shrink-0', !real && 'invisible', zoom !== null && 'cursor-grab active:cursor-grabbing',
              // See-through pictures are often dark, so they get something light behind them.
              /^(png|svg|webp|gif|avif)$/.test(extension(file.name)) && 'bg-[repeating-conic-gradient(#e9e8e2_0_25%,#fffefb_0_50%)] bg-size-[20px_20px]')}
            style={real ? { width: real.width * scale, height: real.height * scale } : undefined} />
        </div>
      </Stage>
      {real && <Bar><Zoom scale={scale} fitted={zoom === null} onZoom={zoomTo} onFit={() => zoomTo(null)} /></Bar>}
    </>
  );
}
