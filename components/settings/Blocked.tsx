'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { blockSenderAction, trustSenderAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { readSender } from '@/lib/text';
import { useMail } from '../Mail';
import { OWNED, Section } from '../Section';
import { Tool } from '../Tool';
import { useSave } from './Save';

/** Senders, each with a way to take them off the list. */
function Senders({ list, remove, take, done }: { list: string[]; remove: string; take: (sender: string) => Promise<void>; done: string }) {
  const { toast } = useMail();
  return (
    <ul className={OWNED}>
      {list.map((a) => (
        <li key={a}><span className="min-w-0 flex-1 truncate">{a}{a.startsWith('@') && <span className="text-muted-foreground"> (everyone there)</span>}</span>
          <Tool plain label={`${remove} ${a}`} onClick={() => { take(a).then(() => toast({ text: `${a} ${done}` }), () => toast({ text: "That didn't work. Try again.", bad: true })); }}><X /></Tool>
        </li>
      ))}
    </ul>
  );
}

export function Blocked({ blocked, allowed }: { blocked: string[]; allowed: string[] }) {
  const { addresses } = useMail();
  const [typed, setTyped] = useState('');
  const { save, pending, error, setError } = useSave();
  return (
    <>
      <Section id="blocked" title="Blocked" about="You can also block someone from the menu on their email, or by reporting it as spam.">
        <form onSubmit={(e) => {
          e.preventDefault();
          const sender = readSender(typed);
          if (pending) return;
          if (!sender) return setError('Write an address, or a domain like example.com.');
          if (addresses.some((a) => a === sender || a.endsWith(sender))) return setError("That's one of your own.");
          save(async () => { await blockSenderAction(sender, true); return null; }, { done: `New mail from ${sender} goes to Spam.`, then: () => setTyped('') });
        }}>
          <Field>
            <FieldLabel htmlFor="block">Block a sender</FieldLabel>
            <div className="flex gap-2">
              <Input id="block" value={typed} placeholder="someone@example.com" inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={320} onChange={(e) => { setTyped(e.target.value); setError(''); }} />
              <Button type="submit" variant="outline" disabled={pending}>Block</Button>
            </div>
            <FieldDescription>To block everyone at a domain, write only the domain, like example.com.</FieldDescription>
            {error && <FieldError>{error}</FieldError>}
          </Field>
        </form>
        {blocked.length > 0 && <Senders list={blocked} remove="Unblock" take={(a) => blockSenderAction(a, false)} done="is no longer blocked." />}
      </Section>
      {allowed.length > 0 && (
        <Section title="Never spam" about="You said their mail is fine, so the check leaves it alone.">
          <Senders list={allowed} remove="Check mail again from" take={(a) => trustSenderAction(a, false)} done="is checked for spam again." />
        </Section>
      )}
    </>
  );
}
