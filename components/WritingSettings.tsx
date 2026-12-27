'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteTemplateAction, savePrefsAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { htmlToText, oneLine } from '@/lib/text';
import type { Prefs, Vacation } from '@/lib/types';
import { DatePick } from './DatePick';
import { Editor } from './Editor';
import { useMail } from './Mail';
import { OWNED, Section } from './Section';
import { Tool } from './Tool';

const BOX = 'flex flex-col overflow-hidden rounded-md border pb-1 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/30';

export function WritingSettings() {
  const { addresses, prefs, templates, toast, confirm } = useMail();
  const save = async (change: Partial<Prefs>, done: string) => {
    const result = await savePrefsAction(change).catch(() => ({ error: "That didn't save. Try again." }));
    toast(result ? { text: result.error, bad: true } : { text: done });
  };
  return (
    <>
      <Signatures addresses={addresses} saved={prefs.signatures} onSave={(signatures) => save({ signatures }, 'Signature saved.')} />
      <Away saved={prefs.vacation} onSave={(vacation) => save({ vacation }, vacation.on ? 'Vacation reply is on.' : 'Vacation reply is off.')} />
      <Section title="Templates" about='Write something once and use it again. To make one, write it in a new email and choose "Save this as a template".'>
        {templates.length > 0 ? (
          <ul className={OWNED}>
            {templates.map((t) => (
              <li key={t.id}>
                <span className="min-w-0 flex-1 py-1"><span className="block truncate font-medium">{t.name}</span><span className="block truncate text-muted-foreground">{oneLine(htmlToText(t.html)).slice(0, 90)}</span></span>
                <Tool plain label={`Delete ${t.name}`} onClick={async () => { if (await confirm({ title: `Delete the template "${t.name}"?`, yes: 'Delete', bad: true })) void deleteTemplateAction(t.id); }}><Trash2 /></Tool>
              </li>
            ))}
          </ul>
        ) : <p className="text-sm text-muted-foreground">You have no templates yet.</p>}
      </Section>
    </>
  );
}

function Signatures({ addresses, saved, onSave }: { addresses: string[]; saved: Record<string, string>; onSave: (all: Record<string, string>) => Promise<void> }) {
  const [address, setAddress] = useState(addresses[0] ?? '');
  const [all, setAll] = useState(saved);
  const [pending, setPending] = useState(false);
  if (addresses.length === 0) return null;
  return (
    <Section title="Signature" about="Added to the end of what you write. Each address can have its own.">
      {addresses.length > 1 && (
        <Field>
          <FieldLabel htmlFor="signature-for">Address</FieldLabel>
          <NativeSelect id="signature-for" value={address} onChange={(e) => setAddress(e.target.value)}>{addresses.map((a) => <NativeSelectOption key={a} value={a}>{a}</NativeSelectOption>)}</NativeSelect>
        </Field>
      )}
      <div className={BOX}><Editor key={address} className="min-h-28" html={all[address] ?? ''} label={`Signature for ${address}`} onChange={(html) => setAll((s) => ({ ...s, [address]: html }))} /></div>
      <Button type="button" className="justify-self-start" disabled={pending} onClick={async () => { setPending(true); await onSave(all); setPending(false); }}>Save signature</Button>
    </Section>
  );
}

function Away({ saved, onSave }: { saved: Vacation; onSave: (v: Vacation) => Promise<void> }) {
  const [v, setV] = useState(saved);
  const [pending, setPending] = useState(false);
  const set = (change: Partial<Vacation>) => setV((old) => ({ ...old, ...change }));
  return (
    <Section title="Vacation reply" about="Answers people for you while you're away, at most once every four days each. Newsletters, automatic mail and spam get no answer.">
      <Field orientation="horizontal">
        <FieldLabel htmlFor="away-on" className="flex-1">Send a vacation reply</FieldLabel>
        <Switch id="away-on" checked={v.on} onCheckedChange={(on) => set({ on })} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field><FieldLabel htmlFor="away-first">First day</FieldLabel><DatePick id="away-first" value={v.start ? new Date(v.start) : undefined} onChange={(day) => set({ start: day ? day.getTime() : null })} /></Field>
        {/* Kept as the end of that day, which is the start of the next. */}
        <Field><FieldLabel htmlFor="away-last">Last day (optional)</FieldLabel><DatePick id="away-last" value={v.end ? dayAfter(new Date(v.end), -1) : undefined} onChange={(day) => set({ end: day ? dayAfter(day, 1).getTime() : null })} /></Field>
      </div>
      <Field>
        <FieldLabel htmlFor="away-subject">Subject</FieldLabel>
        <Input id="away-subject" value={v.subject} maxLength={500} placeholder="Leave empty to answer with theirs" onChange={(e) => set({ subject: e.target.value })} />
      </Field>
      <div className={BOX}><Editor className="min-h-28" html={saved.html} label="Vacation reply" onChange={(html) => set({ html })} /></div>
      <Field orientation="horizontal">
        <Checkbox id="away-known" checked={v.knownOnly} onCheckedChange={(on) => set({ knownOnly: on === true })} />
        <FieldLabel htmlFor="away-known" className="font-normal">Only answer people I&apos;ve written to before</FieldLabel>
      </Field>
      <Button type="button" className="justify-self-start" disabled={pending} onClick={async () => { setPending(true); await onSave(v); setPending(false); }}>Save vacation reply</Button>
    </Section>
  );
}

const dayAfter = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
