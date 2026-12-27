'use client';

import { useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { addFilterAction, blockSenderAction, deleteFilterAction, deleteLabelAction, saveLabelAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Separator } from '@/components/ui/separator';
import { COLORS, type Color, type Filter, type FilterActions, type Label } from '@/lib/types';
import { Dot } from './LabelChip';
import { useMail } from './Mail';
import { OWNED, Section } from './Section';
import { Tool } from './Tool';

const DOES = [
  ['archive', 'Skip the inbox'], ['read', 'Mark as read'], ['star', 'Star it'], ['neverSpam', 'Never send it to Spam'], ['spam', 'Send it to Spam'], ['trash', 'Move it to the trash'],
] as const satisfies [keyof FilterActions, string][];

export function OrganizingSettings({ filters, blocked, wanted }: { filters: Filter[]; blocked: string[]; wanted: string }) {
  const { labels, toast, confirm } = useMail();
  const oops = () => toast({ text: "That didn't work. Try again.", bad: true });
  return (
    <>
      <Section title="Labels" about="Put them on conversations to find them again. One conversation can have several.">
        {labels.length > 0 && <ul className={OWNED}>{labels.map((l) => <LabelRow key={`${l.id}${l.name}${l.color}`} label={l} />)}</ul>}
        <NewLabel used={labels.length} />
      </Section>

      <Section id="filters" title="Filters" about="A filter does something to every new email that matches a search.">
        {filters.length > 0 && (
          <ul className={OWNED}>
            {filters.map((f) => (
              <li key={f.id}>
                <span className="min-w-0 flex-1 py-1 wrap-anywhere"><code className="font-mono text-[13px]">{f.query}</code><span className="block text-muted-foreground">{[
                  ...DOES.filter(([k]) => f.actions[k]).map(([, name]) => name),
                  ...(f.actions.label ? [`Label it ${labels.find((l) => l.id === f.actions.label)?.name ?? ''}`] : []),
                ].join(', ')}</span></span>
                <Tool plain label={`Delete the filter ${f.query}`} onClick={async () => { if (await confirm({ title: 'Delete this filter?', text: 'Mail it already sorted stays where it is.', yes: 'Delete', bad: true })) deleteFilterAction(f.id).catch(oops); }}><Trash2 /></Tool>
              </li>
            ))}
          </ul>
        )}
        {filters.length > 0 && <Separator />}
        <NewFilter wanted={wanted} />
      </Section>

      <Section title="Blocked senders" about={blocked.length > 0 ? 'New conversations from these addresses go to Spam.' : 'Block someone from the menu on their email, or by reporting it as spam.'}>
        {blocked.length > 0 && (
          <ul className={OWNED}>
            {blocked.map((a) => (
              <li key={a}><span className="min-w-0 flex-1 truncate">{a}</span>
                <Tool plain label={`Unblock ${a}`} onClick={() => { blockSenderAction(a, false).then(() => toast({ text: `${a} is no longer blocked.` }), oops); }}><X /></Tool>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}

function ColorPicker({ value, onPick }: { value: Color; onPick: (c: Color) => void }) {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <Dot color={value} />
      <NativeSelect aria-label="Color" value={value} onChange={(e) => onPick(e.target.value as Color)}>
        {COLORS.map((c) => <NativeSelectOption key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</NativeSelectOption>)}
      </NativeSelect>
    </span>
  );
}

function LabelRow({ label }: { label: Label }) {
  const { toast, confirm } = useMail();
  const [name, setName] = useState(label.name);
  const save = async (color: Color) => {
    const result = await saveLabelAction(label.id, name, color).catch(() => ({ error: "That didn't save. Try again." }));
    if (result.error !== undefined) { toast({ text: result.error, bad: true }); setName(label.name); }
  };
  return (
    <li>
      <Input className="min-w-0 flex-1 border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent" value={name} maxLength={60} aria-label={`Name of the label ${label.name}`} onChange={(e) => setName(e.target.value)}
        onBlur={() => { if (name.trim() !== label.name) void save(label.color); }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <ColorPicker value={label.color} onPick={(c) => void save(c)} />
      <Tool plain label={`Delete the label ${label.name}`} onClick={async () => { if (await confirm({ title: `Delete the label "${label.name}"?`, text: 'The mail stays.', yes: 'Delete', bad: true })) void deleteLabelAction(label.id); }}><Trash2 /></Tool>
    </li>
  );
}

function NewLabel({ used }: { used: number }) {
  const { toast } = useMail();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<Color | null>(null);
  const color = picked ?? COLORS[used % (COLORS.length - 1)];
  return (
    <form className="flex flex-wrap items-center gap-2" onSubmit={async (e) => {
      e.preventDefault();
      const result = await saveLabelAction(null, name, color).catch(() => ({ error: "That didn't save. Try again." }));
      if (result.error !== undefined) return toast({ text: result.error, bad: true });
      setName('');
      setPicked(null);
    }}>
      <Input className="min-w-40 flex-1" value={name} maxLength={60} aria-label="New label" placeholder="New label" onChange={(e) => setName(e.target.value)} />
      <ColorPicker value={color} onPick={setPicked} />
      <Button type="submit" variant="outline">Add</Button>
    </form>
  );
}

function NewFilter({ wanted }: { wanted: string }) {
  const { labels, toast } = useMail();
  const [search, setSearch] = useState(wanted);
  const [actions, setActions] = useState<FilterActions>({});
  const [existing, setExisting] = useState(false);
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      if (pending) return;
      setPending(true);
      const result = await addFilterAction(search, actions, existing).catch(() => ({ error: "That didn't save. Try again." }));
      setPending(false);
      if (result.error !== undefined) return setError(result.error);
      toast({ text: existing ? `Filter saved. It matched ${(result as { matched: number }).matched} conversations you already have.` : 'Filter saved.' });
      setSearch('');
      setActions({});
      setExisting(false);
      setError('');
    }}>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="filter-search">When an email matches</FieldLabel>
          <Input id="filter-search" value={search} maxLength={500} autoFocus={!!wanted} autoCapitalize="none" spellCheck={false} placeholder="from:billing@example.com subject:invoice" onChange={(e) => setSearch(e.target.value)} />
          <FieldDescription>Works like the search box: from:, to:, subject:, has:attachment, larger:5M, &quot;exact words&quot;, OR, and a minus for not.</FieldDescription>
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
            <FieldLabel htmlFor="does-label" className="flex-none font-normal">Label it</FieldLabel>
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
        {error && <FieldError>{error}</FieldError>}
        <Button type="submit" className="self-start" disabled={pending}>{pending ? 'Saving…' : 'Add filter'}</Button>
      </FieldGroup>
    </form>
  );
}
