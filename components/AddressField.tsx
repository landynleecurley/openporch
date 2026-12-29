'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { EMAIL_RE, domainOf } from '@/lib/text';
import { OWNED } from './Section';
import { Tool } from './Tool';

/**
 * The list of addresses you use, and a box to add more. `take` gives the list,
 * or null when what's in the box isn't an address. `titled` is for where a
 * heading already says what it is.
 */
export function useAddresses(saved: string[], onChange: (problem: string) => void, titled = false) {
  const [addresses, setAddresses] = useState(saved);
  const [typed, setTyped] = useState('');

  const change = (next: string[]) => {
    setAddresses(next);
    onChange('');
  };
  /** Someone who types an address and goes straight to Save means to add it. */
  const take = () => {
    const next = typed.trim().toLowerCase();
    if (next && !EMAIL_RE.test(next)) {
      onChange(`"${next}" isn't an email address. Write it in full, like hello@yourdomain.com.`);
      return null;
    }
    const all = !next || addresses.includes(next) ? addresses : [...addresses, next];
    change(all);
    setTyped('');
    return all;
  };

  const field = (
    <Field>
      <FieldLabel htmlFor="new-address" className={titled ? 'sr-only' : undefined}>{titled ? 'New address' : 'Addresses'}</FieldLabel>
      {addresses.length > 0 && (
        <ul className={OWNED}>
          {addresses.map((a, i) => (
            <li key={a}>
              {/* Too long for one line, it breaks before the @. */}
              <span className="min-w-0 flex-1 wrap-anywhere">{a.split('@')[0]}<wbr />@{domainOf(a)}</span>
              {i === 0
                ? <Badge variant="secondary">Default</Badge>
                : <Button type="button" variant="ghost" size="sm" onClick={() => change([a, ...addresses.filter((b) => b !== a)])}>Make default</Button>}
              <Tool plain label={`Remove ${a}`} onClick={() => change(addresses.filter((b) => b !== a))}><X /></Tool>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <Input id="new-address" value={typed} placeholder="hello@yourdomain.com" inputMode="email" autoComplete="off"
          autoCapitalize="none" spellCheck={false}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || !typed.trim()) return;
            e.preventDefault();
            take();
          }} />
        <Button type="button" variant="outline" onClick={take}>Add</Button>
      </div>
      <FieldDescription>Use any domain you own, or several. New emails start from the default address.</FieldDescription>
    </Field>
  );
  return { take, field, changed: typed.trim() !== '' || addresses.join() !== saved.join() };
}
