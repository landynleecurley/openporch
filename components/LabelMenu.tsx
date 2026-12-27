'use client';

import { useState } from 'react';
import { Check, Minus, Plus, Tag } from 'lucide-react';
import { type Target, saveLabelAction } from '@/app/actions';
import { Command, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { COLORS, type ThreadRow } from '@/lib/types';
import { Dot } from './LabelChip';
import { useMail } from './Mail';
import { Tool } from './Tool';

/** Puts labels on conversations. Type to find one, or to make a new one. */
export function LabelMenu({ target, threads }: { target: Target; threads: Pick<ThreadRow, 'labels'>[] }) {
  const mail = useMail();
  const [typed, setTyped] = useState('');
  const name = typed.trim();
  const shown = mail.labels.filter((l) => l.name.toLowerCase().includes(name.toLowerCase()));
  const exact = mail.labels.some((l) => l.name.toLowerCase() === name.toLowerCase());

  const make = async () => {
    const made = await saveLabelAction(null, name, COLORS[mail.labels.length % (COLORS.length - 1)]).catch(() => ({ error: "That didn't work. Try again." }));
    if (made.error !== undefined) return mail.toast({ text: made.error, bad: true });
    setTyped('');
    mail.label(target, (made as { id: string }).id, true);
  };

  return (
    <Popover>
      <PopoverTrigger asChild><Tool label="Labels" keys="l"><Tag /></Tool></PopoverTrigger>
      <PopoverContent align="end" className="w-64 p-0">
        <Command shouldFilter={false}>
          <CommandInput value={typed} onValueChange={setTyped} maxLength={60} placeholder="Find or make a label" />
          <CommandList>
            <CommandGroup>
              {shown.map((l) => {
                const n = threads.filter((t) => t.labels.some((o) => o.id === l.id)).length;
                const all = n > 0 && n === threads.length;
                return (
                  <CommandItem key={l.id} value={l.id} onSelect={() => mail.label(target, l.id, !all)}>
                    <Dot color={l.color} />
                    <span className="flex-1 truncate">{l.name}</span>
                    {all ? <Check aria-label="On" /> : n > 0 ? <Minus aria-label="On some" /> : null}
                  </CommandItem>
                );
              })}
              {name && !exact && <CommandItem value="make" onSelect={() => void make()}><Plus />Make &quot;{name}&quot;</CommandItem>}
            </CommandGroup>
            {mail.labels.length === 0 && !name && <p className="p-4 text-sm text-muted-foreground">You have no labels yet. Type a name to make one.</p>}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
