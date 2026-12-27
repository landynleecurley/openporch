'use client';

import { useState } from 'react';
import { savePrefsAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Editor } from '../Editor';
import { useMail } from '../Mail';
import { Section } from '../Section';
import { Fresh, SaveBar, useSave } from './Save';

/** Around an editor that isn't in a writing window. */
export const EDITOR = 'flex flex-col overflow-hidden rounded-md border pb-1 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30';

export function Signatures() {
  const { addresses } = useMail();
  if (addresses.length === 0) return <Section title="No addresses yet"><p className="text-sm text-muted-foreground">Add an address first. Each one can have its own signature.</p></Section>;
  return <Fresh>{(again) => <Form onDiscard={again} />}</Fresh>;
}

function Form({ onDiscard }: { onDiscard: () => void }) {
  const { addresses, prefs: { signatures: saved } } = useMail();
  const [address, setAddress] = useState(addresses[0]);
  const [all, setAll] = useState(saved);
  /** Starts the editor again when its text was changed from outside. */
  const [copied, setCopied] = useState(0);
  const { save, pending, error } = useSave();
  const others = addresses.filter((a) => (all[a] ?? '') !== (all[address] ?? ''));
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (!pending) save(() => savePrefsAction({ signatures: all })); }}>
      <Section id="signature" title="Signature" about={addresses.length > 1 ? 'Each address can have its own. Leave it empty for none.' : 'Leave it empty for none.'}>
        {addresses.length > 1 && (
          <Field>
            <FieldLabel htmlFor="signature-for">For</FieldLabel>
            <NativeSelect id="signature-for" value={address} onChange={(e) => setAddress(e.target.value)}>{addresses.map((a) => <NativeSelectOption key={a} value={a}>{a}</NativeSelectOption>)}</NativeSelect>
          </Field>
        )}
        <div className={EDITOR}><Editor key={`${address}${copied}`} className="min-h-32" html={all[address] ?? ''} label={`Signature for ${address}`} onChange={(html) => setAll((s) => ({ ...s, [address]: html }))} /></div>
        {others.length > 0 && all[address] && (
          <Button type="button" variant="outline" size="sm" className="justify-self-start max-md:h-10" onClick={() => { setAll(Object.fromEntries(addresses.map((a) => [a, all[address]]))); setCopied(copied + 1); }}>Use this for every address</Button>
        )}
      </Section>
      <SaveBar dirty={addresses.some((a) => (all[a] ?? '') !== (saved[a] ?? ''))} pending={pending} error={error} onDiscard={onDiscard} />
    </form>
  );
}
