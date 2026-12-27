'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Filter as Funnel, Pencil, Plus, Trash2 } from 'lucide-react';
import { deleteFilterAction, saveFilterAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { placeLink } from '@/lib/links';
import type { Filter, FilterActions } from '@/lib/types';
import { useMail } from '../Mail';
import { Tool } from '../Tool';
import { Owned } from './Owned';
import { useSave } from './Save';

const DOES = [
  ['archive', 'Skip the inbox'], ['read', 'Mark as read'], ['star', 'Star it'], ['neverSpam', 'Never send it to Spam'], ['spam', 'Send it to Spam'], ['trash', 'Move it to the trash'],
] as const satisfies [keyof FilterActions, string][];

/** `wanted` is a search to start a new filter with. */
export function Filters({ filters, wanted }: { filters: Filter[]; wanted: string }) {
  const { labels, toast, confirm } = useMail();
  const [open, setOpen] = useState<Filter | null>(wanted ? { id: '', query: wanted, actions: {} } : null);
  return (
    <>
      <Owned id="filters" title="Your filters" add={<><Plus />New filter</>} onAdd={() => setOpen({ id: '', query: '', actions: {} })}
        empty={{ icon: Funnel, title: 'No filters yet', text: 'Label invoices, skip the inbox for newsletters, or star mail from someone.' }}>
        {filters.map((f) => (
          <li key={f.id}>
            <span className="min-w-0 flex-1 py-1.5 wrap-anywhere"><code className="font-mono text-[13px]">{f.query}</code><span className="block text-muted-foreground">{[
              ...DOES.filter(([k]) => f.actions[k]).map(([, name]) => name),
              ...(f.actions.label ? [`Label it ${labels.find((l) => l.id === f.actions.label)?.name ?? ''}`] : []),
            ].join(', ')}</span></span>
            <Tool plain label={`Edit the filter ${f.query}`} onClick={() => setOpen(f)}><Pencil /></Tool>
            <Tool plain label={`Delete the filter ${f.query}`} onClick={async () => {
              if (await confirm({ title: 'Delete this filter?', text: 'Mail it already sorted stays where it is.', yes: 'Delete', bad: true })) deleteFilterAction(f.id).catch(() => toast({ text: "That didn't work. Try again.", bad: true }));
            }}><Trash2 /></Tool>
          </li>
        ))}
      </Owned>
      <Dialog open={open !== null} onOpenChange={(to) => { if (!to) setOpen(null); }}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">{open && <Form filter={open} onDone={() => setOpen(null)} />}</DialogContent>
      </Dialog>
    </>
  );
}

function Form({ filter, onDone }: { filter: Filter; onDone: () => void }) {
  const { labels, toast } = useMail();
  const [search, setSearch] = useState(filter.query);
  const [actions, setActions] = useState<FilterActions>(filter.actions);
  const [existing, setExisting] = useState(false);
  const { save, pending, error } = useSave();
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      let matched = 0;
      save(async () => {
        const result = await saveFilterAction(filter.id || null, search, actions, existing);
        if (result.error !== undefined) return result;
        ({ matched } = result);
        return null;
      }, { done: 'Filter saved.', then: () => {
        if (existing) toast({ text: `Filter saved. It matched ${matched} ${matched === 1 ? 'conversation' : 'conversations'} you already have.` });
        onDone();
      } });
    }}>
      <DialogHeader className="pb-5"><DialogTitle>{filter.id ? 'Edit filter' : 'New filter'}</DialogTitle><DialogDescription>It runs on every new email.</DialogDescription></DialogHeader>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="filter-search">When an email matches</FieldLabel>
          <Input id="filter-search" value={search} maxLength={500} autoFocus={!filter.id} autoCapitalize="none" autoComplete="off" spellCheck={false} placeholder="from:billing@example.com subject:invoice" onChange={(e) => setSearch(e.target.value)} />
          <FieldDescription>
            Works like the search box: from:, to:, subject:, has:attachment, larger:5M, &quot;exact words&quot;, OR, and a minus for not.
            {search.trim() && <> <Link href={placeLink({ folder: 'search', name: search.trim() })} target="_blank" prefetch={false} className="font-medium text-primary underline underline-offset-4">See what it matches now</Link></>}
          </FieldDescription>
        </Field>
        <FieldSet className="gap-3">
          <FieldLegend variant="label">Do this</FieldLegend>
          <div className="grid gap-3 sm:grid-cols-2">
            {DOES.map(([key, name]) => (
              <Field key={key} orientation="horizontal">
                <Checkbox id={`does-${key}`} checked={!!actions[key]} onCheckedChange={(on) => setActions({ ...actions, [key]: on === true })} />
                <FieldLabel htmlFor={`does-${key}`} className="font-normal">{name}</FieldLabel>
              </Field>
            ))}
          </div>
          <Field orientation="horizontal">
            <FieldLabel htmlFor="does-label" className="flex-none! font-normal">Label it</FieldLabel>
            <NativeSelect id="does-label" value={actions.label ?? ''} onChange={(e) => setActions({ ...actions, label: e.target.value || undefined })}>
              <NativeSelectOption value="">No label</NativeSelectOption>
              {labels.map((l) => <NativeSelectOption key={l.id} value={l.id}>{l.name}</NativeSelectOption>)}
            </NativeSelect>
          </Field>
        </FieldSet>
        <Field orientation="horizontal">
          <Checkbox id="does-existing" checked={existing} onCheckedChange={(on) => setExisting(on === true)} />
          <FieldLabel htmlFor="does-existing" className="font-normal">Also do it to matching mail I already have</FieldLabel>
        </Field>
        {error && !pending && <FieldError>{error}</FieldError>}
        <DialogFooter><Button type="button" variant="ghost" onClick={onDone}>Cancel</Button><Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save filter'}</Button></DialogFooter>
      </FieldGroup>
    </form>
  );
}
