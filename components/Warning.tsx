'use client';

import { ShieldAlert } from 'lucide-react';
import { trustSenderAction } from '@/app/actions';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { explain } from '@/lib/spam';
import type { MessageRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useMail } from './Mail';

/** What looks wrong about an email, and what you can do about it. You may have put it in Spam yourself, so it doesn't say that this is why. */
export function Warning({ message: m, spam, onMove }: {
  message: MessageRow;
  /** Whether it's in Spam. */
  spam: boolean;
  onMove: (to: 'spam' | 'inbox') => void;
}) {
  const mail = useMail();
  if (m.outgoing || !(spam || m.suspicious)) return null;
  const why = explain(m.signs);
  // Mail from before signs were kept only has a warning when its address was faked.
  const faked = !m.signs || m.signs.split(' ').includes('forged') || mail.addresses.some((a) => a.toLowerCase() === m.fromAddr.toLowerCase());
  const trust = () => trustSenderAction(m.fromAddr, true).then(
    () => mail.toast({ text: `Mail from ${m.fromAddr} won't go to Spam.`, action: { name: 'Undo', run: () => void trustSenderAction(m.fromAddr, false) } }),
    () => mail.toast({ text: "That didn't work. Try again.", bad: true }),
  );
  const button = (text: string, onClick: () => void) => <Button type="button" variant="outline" size="sm" className="text-foreground max-md:h-10" onClick={onClick}>{text}</Button>;
  return (
    <Alert variant={spam ? 'default' : 'destructive'} className={cn('mb-4', spam ? 'bg-muted' : 'border-destructive/40 bg-destructive/5')}>
      <ShieldAlert />
      <AlertTitle>{spam ? 'This email is in Spam' : 'Be careful with this email'}</AlertTitle>
      <AlertDescription className="gap-1.5">
        {!spam && <p>{faked && `It may not really be from ${m.fromAddr}. `}Don&apos;t open links or send any details{faked ? '.' : " unless you're sure about it."}</p>}
        {spam && why.length > 0 && <p>What looks wrong:</p>}
        {why.length > 0
          ? <ul className="grid list-disc gap-0.5 pl-4">{why.map((text) => <li key={text}>{text}</li>)}</ul>
          : spam && <p>You reported or blocked its sender, or one of your filters sent it here.</p>}
        <div className="mt-1 flex flex-wrap gap-2 print:hidden">
          {spam ? button('Not spam', () => onMove('inbox')) : button('Report spam', () => onMove('spam'))}
          {!spam && !faked && button('Looks fine', () => void trust())}
        </div>
      </AlertDescription>
    </Alert>
  );
}
