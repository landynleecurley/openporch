'use client';

import { ago, exactTime, fullTime, longTime, shortTime } from '@/lib/when';
import { cn } from '@/lib/utils';
import { useClock } from './Clock';

/**
 * A time in the reader's own zone, short enough for a list. `long` reads well
 * in a sentence, and `full` has the date and how long ago it was. Point at any
 * of them for all of it.
 */
export function Time({ at, long = false, full = false, className }: { at: number; long?: boolean; full?: boolean; className?: string }) {
  const clock = useClock();
  const past = full && ago(at, clock);
  return (
    <time dateTime={new Date(at).toISOString()} title={fullTime(at, clock)} className={cn('whitespace-nowrap', className)}>
      {full ? exactTime(at, clock) : long ? longTime(at, clock) : shortTime(at, clock)}{past && ` (${past})`}
    </time>
  );
}
