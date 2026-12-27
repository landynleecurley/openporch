'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { placeLink } from '@/lib/links';
import type { ThreadRow } from '@/lib/types';

const EVERY = 60_000;
/** Notifications are a choice for this browser, so it's kept in it. */
export const NOTIFY = 'notify';

export function wantsNotifications(): boolean {
  try {
    return 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem(NOTIFY) === '1';
  } catch {
    return false;
  }
}

/** Brings in new mail while you're looking, and as soon as you come back. */
export function AutoRefresh({ newest }: { newest: Pick<ThreadRow, 'id' | 'who' | 'subject' | 'at'> | null }) {
  const router = useRouter();
  const seen = useRef<number | null>(null);

  useEffect(() => {
    // Search needs to know when your day starts.
    document.cookie = `tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}; path=/; max-age=31536000; samesite=lax`;
    let last = Date.now();
    const check = (wait: number) => {
      const away = document.visibilityState !== 'visible' && !wantsNotifications();
      if (away || !navigator.onLine || Date.now() - last < wait) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(() => check(EVERY - 1000), EVERY);
    const back = () => { if (document.visibilityState === 'visible') check(5000); };
    document.addEventListener('visibilitychange', back);
    addEventListener('focus', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      removeEventListener('focus', back);
    };
  }, [router]);

  useEffect(() => {
    const before = seen.current;
    seen.current = Math.max(before ?? 0, newest?.at ?? 0);
    if (!newest || before === null || newest.at <= before || document.hasFocus() || !wantsNotifications()) return;
    try {
      const n = new Notification(newest.who, { body: newest.subject || '(no subject)', tag: newest.id, icon: '/apple-icon.png' });
      n.onclick = () => {
        focus();
        router.push(placeLink({ folder: 'inbox', thread: newest.id }));
        n.close();
      };
    } catch { /* Phones only allow these from installed apps. */ }
  }, [newest, router]);
  return null;
}
