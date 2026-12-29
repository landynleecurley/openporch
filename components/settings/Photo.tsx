'use client';

import { useEffect, useRef, useState } from 'react';
import { ImageUp } from 'lucide-react';
import { savePictureAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldError, FieldLabel } from '@/components/ui/field';
import { YourFace } from '../Face';
import { FileButton } from '../FileButton';
import { useMail } from '../Mail';
import { Section } from '../Section';
import { useSave } from './Save';

/** How many pixels wide it's kept, which is sharp at every size it's shown. */
const SIDE = 512;

export function Photo() {
  const { photo } = useMail();
  const { save, pending, error, setError } = useSave();
  const [picked, setPicked] = useState<HTMLImageElement | null>(null);
  useEffect(() => () => { if (picked) URL.revokeObjectURL(picked.src); }, [picked]);

  const open = async (file: File | undefined) => {
    if (!file) return;
    const image = new Image();
    image.src = URL.createObjectURL(file);
    const works = await image.decode().then(() => image.naturalWidth > 0, () => false);
    setError(works ? '' : "This browser can't open that file as a picture. Try a JPG or PNG.");
    if (works) setPicked(image);
    else URL.revokeObjectURL(image.src);
  };

  return (
    <Section id="photo" title="Photo" about="You see it in the menu and next to emails you sent. It isn't sent along with your mail.">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-4">
        <YourFace className="size-20 text-2xl" />
        <div className="flex flex-wrap gap-2">
          <FileButton label={photo ? 'Change photo' : 'Choose a photo'} icon={<ImageUp />} variant="outline" accept="image/*" onFiles={([file]) => void open(file)} />
          {photo && <Button type="button" variant="ghost" disabled={pending} onClick={() => save(() => savePictureAction('photo', null), { done: 'Photo removed.' })}>Remove</Button>}
        </div>
      </div>
      {error && !picked && <FieldError>{error}</FieldError>}
      <Dialog open={picked !== null} onOpenChange={(to) => { if (!to && !pending) setPicked(null); }}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-sm">
          <DialogHeader><DialogTitle>Fit your photo</DialogTitle><DialogDescription>Drag it into place.</DialogDescription></DialogHeader>
          {picked && (
            <Crop image={picked} pending={pending} error={error} onCancel={() => setPicked(null)}
              onDone={(file) => save(() => savePictureAction('photo', file), { done: 'Photo saved.', then: () => setPicked(null) })} />
          )}
        </DialogContent>
      </Dialog>
    </Section>
  );
}

/** Everything is measured in widths of the square, so it's the same on every screen. */
function Crop({ image, pending, error, onDone, onCancel }: { image: HTMLImageElement; pending: boolean; error: string; onDone: (file: File) => void; onCancel: () => void }) {
  const { naturalWidth: wide, naturalHeight: high } = image;
  const [at, setAt] = useState({ x: 0, y: 0, zoom: 1 });
  const from = useRef<{ x: number; y: number } | null>(null);
  const short = Math.min(wide, high);
  const size = (zoom: number) => ({ w: (wide / short) * zoom, h: (high / short) * zoom });

  /** Keeps the square filled. */
  const move = (x: number, y: number, zoom = at.zoom) => {
    const { w, h } = size(zoom);
    const within = (n: number, side: number) => Math.min((side - 1) / 2, Math.max((1 - side) / 2, n));
    setAt({ x: within(x, w), y: within(y, h), zoom });
  };
  const { w, h } = size(at.zoom);

  const cut = () => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = SIDE;
    const draw = canvas.getContext('2d')!;
    draw.fillStyle = '#fff';
    draw.fillRect(0, 0, SIDE, SIDE);
    draw.imageSmoothingQuality = 'high';
    draw.drawImage(image, (0.5 + at.x - w / 2) * SIDE, (0.5 + at.y - h / 2) * SIDE, w * SIDE, h * SIDE);
    // Drawn again, so where and when it was taken isn't in it.
    canvas.toBlob((blob) => { if (blob) onDone(new File([blob], 'photo.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', 0.9);
  };

  return (
    <div className="grid gap-5">
      <div role="group" aria-label="Your photo. Move it with the arrow keys." tabIndex={0}
        className="relative mx-auto aspect-square w-full max-w-72 cursor-grab touch-none overflow-hidden rounded-md bg-muted outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={(e) => {
          if (!from.current) return;
          const side = e.currentTarget.clientWidth;
          move(at.x + (e.clientX - from.current.x) / side, at.y + (e.clientY - from.current.y) / side);
          from.current = { x: e.clientX, y: e.clientY };
        }}
        onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
        onKeyDown={(e) => {
          const [x, y] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key] ?? [];
          if (x === undefined) return;
          e.preventDefault();
          move(at.x + x * 0.02, at.y + y * 0.02);
        }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a picture still on this device */}
        <img src={image.src} alt="" draggable={false} className="pointer-events-none absolute max-w-none" style={{ width: `${w * 100}%`, height: `${h * 100}%`, left: `${(0.5 + at.x - w / 2) * 100}%`, top: `${(0.5 + at.y - h / 2) * 100}%` }} />
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-full shadow-[0_0_0_10rem_rgb(0_0_0/0.55)]" />
      </div>
      <Field>
        <FieldLabel htmlFor="photo-size">Size</FieldLabel>
        <input id="photo-size" type="range" min={1} max={4} step={0.01} value={at.zoom} className="h-6 w-full cursor-pointer accent-primary"
          onChange={(e) => { const zoom = Number(e.target.value); move(at.x * (zoom / at.zoom), at.y * (zoom / at.zoom), zoom); }} />
      </Field>
      {error && !pending && <FieldError>{error}</FieldError>}
      <DialogFooter><Button type="button" variant="ghost" disabled={pending} onClick={onCancel}>Cancel</Button><Button type="button" disabled={pending} onClick={cut}>{pending ? 'Saving…' : 'Save photo'}</Button></DialogFooter>
    </div>
  );
}
