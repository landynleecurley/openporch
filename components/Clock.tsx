'use client';

import { createContext, use, useSyncExternalStore } from 'react';
import { type Clock, myClock } from '@/lib/when';

const Context = createContext<Clock | null>(null);

let mine: Clock | null = null;
const read = () => (mine ??= myClock());
function watch(tell: () => void) {
  const look = () => { mine = myClock(); tell(); };
  const timer = setInterval(look, 30_000);
  // Timers rest while a computer sleeps.
  document.addEventListener('visibilitychange', look);
  return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); };
}

/** Keeps every time on screen true: "today" becomes "yesterday" at midnight. `first` is what the server knew about the reader. */
export function ClockProvider({ first, children }: { first: Clock; children: React.ReactNode }) {
  return <Context value={useSyncExternalStore(watch, read, () => first)}>{children}</Context>;
}

export function useClock(): Clock {
  const clock = use(Context);
  if (!clock) throw new Error('Not inside a ClockProvider');
  return clock;
}

/** Tells the server your time zone, for the next page it draws and for searches by date. */
export const saveZone = () => {
  document.cookie = `tz=${encodeURIComponent(myClock().zone)}; path=/; max-age=31536000; samesite=lax`;
};
