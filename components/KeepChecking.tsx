'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** Looks again every few seconds while you're on the page, so it moves on by itself. Gives up after a while. */
export function KeepChecking({ seconds = 6, minutes = 10 }: { seconds?: number; minutes?: number }) {
  const router = useRouter();
  const [round, setRound] = useState(0);
  const [over, setOver] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    const began = Date.now();
    const look = () => start(() => router.refresh());
    const timer = setInterval(() => {
      if (Date.now() - began > minutes * 60_000) {
        clearInterval(timer);
        setOver(true);
      } else if (document.visibilityState === 'visible') look();
    }, seconds * 1000);
    // Most people come back from doing the step in another tab.
    const back = () => { if (document.visibilityState === 'visible') look(); };
    document.addEventListener('visibilitychange', back);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
    };
  }, [router, seconds, minutes, round]);

  return (
    <div className="flex min-h-9 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
      <Button type="button" variant="outline" size="sm" disabled={pending} className="max-sm:h-10"
        onClick={() => { setOver(false); setRound(round + 1); start(() => router.refresh()); }}>
        <RefreshCw className={cn(pending && 'motion-safe:animate-spin')} />Check now
      </Button>
      {over ? 'It stopped checking by itself.' : 'This page also checks by itself.'}
    </div>
  );
}
