'use client';

import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { deleteLabelAction, saveLabelAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { COLORS, type Color, type Label } from '@/lib/types';
import { Dot } from '../LabelChip';
import { useMail } from '../Mail';
import { OWNED, Section } from '../Section';
import { Tool } from '../Tool';

export function Labels() {
  const { labels } = useMail();
  return (
    <Section id="labels" title="Your labels" about="One conversation can have several. Click a name to change it.">
      {labels.length > 0 && <ul className={OWNED}>{labels.map((l) => <LabelRow key={`${l.id}${l.name}${l.color}`} label={l} />)}</ul>}
      <NewLabel used={labels.length} />
    </Section>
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
