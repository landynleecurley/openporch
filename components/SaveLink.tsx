'use client';

import { useState } from 'react';
import { cn } from '@/lib/utils';
import { useMail } from './Mail';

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
    const files = [new File([data], name, { type })];
    await navigator.share({ files }).catch((err: Error) => {
      // A big file can take longer than a tap is good for.
      if (err.name === 'NotAllowedError') toast({ text: `${name} is ready.`, action: { name: 'Save', run: () => void navigator.share({ files }).catch(() => {}) }, seconds: 30 });
    });
  };

  return (
    <a href={href} aria-busy={busy} className={cn(className, busy && 'animate-pulse')} {...props}
      onClick={(e) => {
        onClick?.(e);
        // Only iPhones and iPads have this.
        if (!('standalone' in navigator) || navigator.standalone !== true) return;
        e.preventDefault();
        if (!busy) void share();
      }} />
  );
}
