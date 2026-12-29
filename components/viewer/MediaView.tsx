'use client';

import { useState } from 'react';
import { Music } from 'lucide-react';
import type { AttachmentRow } from '@/lib/types';
import { Damaged, Stage } from './parts';

export function MediaView({ file, kind }: { file: AttachmentRow; kind: 'video' | 'audio' }) {
  const [failed, setFailed] = useState(false);
  const player = { src: `/attachments/${file.id}`, controls: true, preload: 'metadata', onError: () => setFailed(true), 'aria-label': file.name } as const;
  if (failed) return <Damaged file={file} />;
  if (kind === 'video') return <Stage><video {...player} playsInline className="absolute inset-0 size-full" /></Stage>;
  return (
    <Stage className="grid place-items-center p-6">
      <div className="flex w-full max-w-md flex-col items-center gap-6">
        <span className="grid size-28 place-items-center rounded-2xl bg-muted"><Music className="size-10" /></span>
        <audio {...player} className="w-full" />
      </div>
    </Stage>
  );
}
