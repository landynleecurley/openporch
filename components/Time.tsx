'use client';

import { useSyncExternalStore } from 'react';

const never = () => () => {};

/** In the reader's own time zone, which only their browser knows. */
export function Time({ at, long = false }: { at: number; long?: boolean }) {
  const here = useSyncExternalStore(never, () => true, () => false);
  const zone = here ? undefined : 'UTC';
  const date = new Date(at);
  const day = (d: Date) => d.toLocaleDateString('en-US', { timeZone: zone });
  const today = here && day(date) === day(new Date());
  const time: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit', timeZone: zone };
  const thisYear = date.getFullYear() === new Date().getFullYear();
  const text = long
    ? date.toLocaleString('en-US', { month: 'short', day: 'numeric', ...(!thisYear && { year: 'numeric' }), ...time })
    : today
      ? date.toLocaleTimeString('en-US', time)
      : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(!thisYear && { year: 'numeric' }), timeZone: zone });
  return <time dateTime={date.toISOString()}>{text}</time>;
}
