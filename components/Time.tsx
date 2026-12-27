'use client';

import { useSyncExternalStore } from 'react';
import { ago } from '@/lib/when';

const never = () => () => {};

/** In the reader's own time zone, which only their browser knows. `full` also says how long ago. */
export function Time({ at, long = false, full = false, className }: { at: number; long?: boolean; full?: boolean; className?: string }) {
  const here = useSyncExternalStore(never, () => true, () => false);
  const zone = here ? undefined : 'UTC';
  const date = new Date(at);
  const now = new Date();
  const day = (d: Date) => d.toLocaleDateString('en-US', { timeZone: zone });
  const today = here && day(date) === day(now);
  const time: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', timeZone: zone };
  const year = date.getFullYear() !== now.getFullYear() && { year: 'numeric' as const };
  const dated = date.toLocaleDateString('en-US', { ...(full && { weekday: 'short' }), month: 'short', day: 'numeric', ...year, timeZone: zone });
  const clock = date.toLocaleTimeString('en-US', time);
  // Joined here because Safari puts "at" between them.
  const text = long || full ? `${dated}, ${clock}` : today ? clock : dated;
  const since = full && here ? ago(at, now.getTime()) : '';
  return (
    <time suppressHydrationWarning dateTime={date.toISOString()} className={className} title={date.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short', timeZone: zone })}>
      {text}{since && ` (${since})`}
    </time>
  );
}
