'use client';

import { useState } from 'react';
import { savePrefsAction } from '@/app/actions';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldLabel, FieldTitle } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import type { Vacation as Reply } from '@/lib/types';
import { useClock } from '../Clock';
import { DatePick } from '../DatePick';
import { Editor } from '../Editor';
import { Status } from '../Guide';
import { useMail } from '../Mail';
import { Section } from '../Section';
import { Row, Rows } from './Page';
import { Fresh, SaveBar, useSave } from './Save';
import { EDITOR } from './Signatures';

const dayAfter = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

export const Vacation = () => <Fresh>{(again) => <Form onDiscard={again} />}</Fresh>;

function Form({ onDiscard }: { onDiscard: () => void }) {
  const { prefs: { vacation: saved } } = useMail();
  const [v, setV] = useState(saved);
  const { now, locale } = useClock();
  const day = (at: number) => new Date(at).toLocaleDateString(locale, { weekday: 'long', month: 'long', day: 'numeric' });
  const { save, pending, error } = useSave();
  const set = (change: Partial<Reply>) => setV((old) => ({ ...old, ...change }));
  const dirty = (Object.keys(v) as (keyof Reply)[]).some((key) => v[key] !== saved[key]);
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (!pending) save(() => savePrefsAction({ vacation: v }), { done: v.on ? 'Vacation reply is on.' : 'Vacation reply is off.' });
    }}>
      {saved.on && (
        // The days are the reader's own, which only their browser knows.
        <div suppressHydrationWarning>
          {saved.end && saved.end <= now ? <Status is="note" title="Your vacation reply has ended">It ran until {day(saved.end - 1)}.</Status>
            : saved.start && saved.start > now ? <Status is="note" title={`Your vacation reply starts on ${day(saved.start)}`} />
              : <Status is="done" title="Your vacation reply is on">{saved.end ? `It stops by itself after ${day(saved.end - 1)}.` : 'It goes on until you turn it off.'}</Status>}
        </div>
      )}
      <Rows>
        <Row id="vacation" name="Send a vacation reply" about="At most once every four days to each person. Newsletters, automatic mail and spam get no answer.">
          {(id) => <Switch id={id} checked={v.on} onCheckedChange={(on) => set({ on })} />}
        </Row>
      </Rows>
      <Section title="When">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field><FieldLabel htmlFor="away-first">First day</FieldLabel><DatePick id="away-first" value={v.start ? new Date(v.start) : undefined} onChange={(d) => set({ start: d ? d.getTime() : null })} /></Field>
          {/* Kept as the end of that day, which is the start of the next. */}
          <Field><FieldLabel htmlFor="away-last">Last day (optional)</FieldLabel><DatePick id="away-last" value={v.end ? dayAfter(new Date(v.end), -1) : undefined} onChange={(d) => set({ end: d ? dayAfter(d, 1).getTime() : null })} /></Field>
        </div>
      </Section>
      <Section title="What it says">
        <Field>
          <FieldLabel htmlFor="away-subject">Subject</FieldLabel>
          <Input id="away-subject" value={v.subject} maxLength={500} placeholder="Leave empty to answer with theirs" onChange={(e) => set({ subject: e.target.value })} />
        </Field>
        <Field>
          <FieldTitle>Message</FieldTitle>
          <div className={EDITOR}><Editor className="min-h-32" html={saved.html} label="Vacation reply" onChange={(html) => set({ html })} /></div>
        </Field>
        <Field orientation="horizontal">
          <Checkbox id="away-known" checked={v.knownOnly} onCheckedChange={(on) => set({ knownOnly: on === true })} />
          <FieldLabel htmlFor="away-known" className="font-normal">Only answer people I&apos;ve written to before</FieldLabel>
        </Field>
      </Section>
      <SaveBar dirty={dirty} pending={pending} error={error} onDiscard={onDiscard} />
    </form>
  );
}
