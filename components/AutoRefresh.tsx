'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { placeLink } from '@/lib/links';
import type { ThreadRow } from '@/lib/types';

const EVERY = 5_000;
/** Notifications are a choice for this browser, so it's kept in it. */
export const NOTIFY = 'notify';

export function wantsNotifications(): boolean {
  try {
    return 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem(NOTIFY) === '1';
  } catch {
    return false;
  }
}

type Props = {
  newest: Pick<ThreadRow, 'id' | 'who' | 'subject' | 'at'> | null;
  /** Mail can arrive at any moment. In the demo it can't. */
  live: boolean;
};

/** Brings in new mail within seconds while you're looking, and as soon as you come back. */
export function AutoRefresh({ newest, live }: Props) {
  const router = useRouter();
  const seen = useRef<number | null>(null);

  useEffect(() => {
    // Search needs to know when your day starts.
    document.cookie = `tz=${encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone)}; path=/; max-age=31536000; samesite=lax`;
    let last = Date.now();
    let used = last;
    let asked = 0;
    let mark: string | null = null;
    const refresh = () => {
      last = Date.now();
      router.refresh();
    };
    const look = async () => {
      const visible = document.visibilityState === 'visible';
      if (!navigator.onLine || (!visible && !wantsNotifications())) return;
      const now = Date.now();
      const inUse = visible && now - used < 10 * 60_000;
      // Sends what's due and brings back what was snoozed. It wakes the database, so not all night.
      if ((inUse || !live) && now - last >= 60_000) refresh();
      if (!live || now - asked < (inUse ? EVERY : 30_000) - 500) return;
      asked = now;
      const res = await fetch('/api/changes').catch(() => null);
      if (!res?.ok) return;
      const next = await res.text();
      if (mark !== null && next !== mark) refresh();
      mark = next;
    };
    void look();
    const timer = setInterval(look, EVERY);
    const touched = () => { used = Date.now(); };
    const back = () => {
      if (document.visibilityState !== 'visible') return;
      touched();
      if (Date.now() - last > EVERY) refresh();
    };
    document.addEventListener('visibilitychange', back);
    addEventListener('focus', back);
    addEventListener('pointerdown', touched);
    addEventListener('keydown', touched);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      removeEventListener('focus', back);
      removeEventListener('pointerdown', touched);
      removeEventListener('keydown', touched);
    };
  }, [router, live]);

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
