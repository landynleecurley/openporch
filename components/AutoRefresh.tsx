'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

const EVERY = 60_000;

/** Brings in new mail while you're looking, and as soon as you come back. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => {
    let last = Date.now();
    const check = (wait: number) => {
      if (document.visibilityState !== 'visible' || !navigator.onLine || Date.now() - last < wait) return;
      last = Date.now();
      router.refresh();
    };
    const timer = setInterval(() => check(EVERY - 1000), EVERY);
    const back = () => check(5000);
    document.addEventListener('visibilitychange', back);
    addEventListener('focus', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      removeEventListener('focus', back);
    };
  }, [router]);
  return null;
}
