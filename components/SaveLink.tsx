'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { useMail } from './Mail';

/** Only iPhones and iPads have this, and only say yes in the installed app. */
export const inApplesApp = () => 'standalone' in navigator && navigator.standalone === true;

export async function shareFiles(files: File[], toast: ReturnType<typeof useMail>['toast']) {
  await navigator.share({ files }).catch((err: Error) => {
    // A big file can take longer than a tap is good for.
    if (err.name !== 'NotAllowedError') return;
    toast({ text: files.length > 1 ? 'Your files are ready.' : `${files[0].name} is ready.`, action: { name: 'Save', run: () => void navigator.share({ files }).catch(() => {}) }, seconds: 30 });
  });
}

type Props = React.ComponentProps<'a'> & { href: string; name: string; type: string };

/**
 * Downloads a file. In the app installed on an iPhone or iPad a download
 * covers the screen with no way back, so there it goes to the share sheet,
 * which can save it.
 */
export function SaveLink({ href, name, type, className, onClick, ...props }: Props) {
  const { toast } = useMail();
  const [busy, setBusy] = useState(false);

  const share = async () => {
    setBusy(true);
    const data = await fetch(href).then((res) => (res.ok ? res.blob() : null)).catch(() => null);
    setBusy(false);
    if (!data) return toast({ text: "That didn't download. Try again.", bad: true });
    await shareFiles([new File([data], name, { type })], toast);
  };

  return (
    <a href={href} aria-busy={busy} className={cn(className, busy && 'animate-pulse')} {...props}
      onClick={(e) => {
        onClick?.(e);
        if (!inApplesApp()) return;
        e.preventDefault();
        if (!busy) void share();
      }} />
  );
}
