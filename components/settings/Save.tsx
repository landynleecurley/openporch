'use client';

import { Fragment, useEffect, useState, useTransition } from 'react';
import { unstable_rethrow, useRouter } from 'next/navigation';
import type { FormState } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { useMail } from '../Mail';

/** Runs a save, says when it worked, and keeps what went wrong for next to the button. */
export function useSave() {
  const { toast } = useMail();
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const save = (run: () => Promise<FormState>, { done = 'Saved.', then }: { done?: string; then?: () => void } = {}) => start(async () => {
    try {
      const result = await run();
      setError(result?.error ?? '');
      if (result) return;
      toast({ text: done, seconds: 3 });
      then?.();
    } catch (err) {
      unstable_rethrow(err);
      setError("The app didn't answer. Reload the page to see whether this was saved.");
    }
  });
  return { save, pending, error, setError };
}

/** Starts a form over from what's saved, for Discard. */
export function Fresh({ children }: { children: (again: () => void) => React.ReactNode }) {
  const [n, setN] = useState(0);
  return <Fragment key={n}>{children(() => setN(n + 1))}</Fragment>;
}

/** Comes up at the bottom of a form once something changed, and asks before you leave without saving. */
export function SaveBar({ dirty, pending, error, onDiscard }: { dirty: boolean; pending: boolean; error: string; onDiscard: () => void }) {
  const { confirm } = useMail();
  const router = useRouter();
  useEffect(() => {
    if (!dirty) return;
    const close = (e: BeforeUnloadEvent) => e.preventDefault();
    const follow = async (e: MouseEvent) => {
      const link = (e.target as Element).closest('a');
      if (!link?.href || link.target || link.origin !== location.origin || link.closest('[contenteditable]') || e.button || e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      if (await confirm({ title: 'Leave without saving?', text: "Your changes here won't be kept.", yes: 'Leave', bad: true })) router.push(link.pathname + link.search + link.hash);
    };
    addEventListener('beforeunload', close);
    // Before the link itself hears about it.
    document.addEventListener('click', follow, true);
    return () => {
      removeEventListener('beforeunload', close);
      document.removeEventListener('click', follow, true);
    };
  }, [confirm, dirty, router]);

  if (!dirty && !pending) return null;
  return (
    <div className="sticky bottom-0 z-10 -mx-3 flex flex-wrap items-center gap-2 border-t bg-background px-3 pt-3 pb-[max(0.75rem,var(--bar))] @3xl/settings:-mx-7 @3xl/settings:px-7">
      <p role="status" className="min-w-0 flex-1 basis-52 text-sm">{error && !pending ? <span className="text-destructive">{error}</span> : <span className="text-muted-foreground">You have unsaved changes.</span>}</p>
      <Button type="button" variant="ghost" className="max-md:h-10" disabled={pending} onClick={onDiscard}>Discard</Button>
      <Button type="submit" className="max-md:h-10" disabled={pending}>{pending ? 'Saving…' : 'Save changes'}</Button>
    </div>
  );
}
