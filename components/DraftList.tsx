'use client';

import { CalendarClock, Trash2 } from 'lucide-react';
import { discardDraftAction, takeBackAction } from '@/app/writing';
import { htmlToText, oneLine } from '@/lib/text';
import type { Draft } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useMail } from './Mail';
import { Time } from './Time';
import { Tool } from './Tool';

/** Drafts and scheduled email. Both open in a writing window. */
export function DraftList({ drafts, scheduled }: { drafts: Draft[]; scheduled: boolean }) {
  const mail = useMail();
  const open = async (d: Draft) => {
    if (!scheduled) return mail.write(d);
    if (!(await mail.confirm({ title: 'Stop this from being sent?', text: 'It goes back to your drafts, where you can change it.', yes: 'Stop it' }))) return;
    const back = await takeBackAction(d.id).catch(() => null);
    if (back) {
      mail.write(back);
      mail.toast({ text: 'No longer scheduled. It is back in your drafts.' });
    } else mail.toast({ text: 'Too late: it has already gone.', bad: true });
  };
  const discard = async (d: Draft) => {
    if (await mail.confirm({ title: 'Discard this draft?', text: d.subject || undefined, yes: 'Discard', bad: true })) void discardDraftAction(d.id);
  };
  return (
    <ul>
      {drafts.map((d) => (
        <li key={d.id} data-row className="grid grid-cols-[minmax(0,1fr)_auto] items-center border-b pr-1 hover:bg-muted">
          <button type="button" data-thread onClick={() => void open(d)}
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 py-3 pr-2 pl-4 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
            <span className="truncate">{d.to || d.cc || d.bcc || 'No one yet'}</span>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              {d.sendAt ? <><CalendarClock className="size-3.5" aria-label="Goes out" /><Time at={d.sendAt} long className="inline-block first-letter:uppercase" /></> : <Time at={d.at} />}
            </span>
            <span className="col-span-2 truncate font-medium">{d.subject || '(no subject)'}</span>
            <span className={cn('col-span-2 truncate text-muted-foreground', d.error && 'text-destructive')}>{d.error ? `Not sent. ${d.error}` : oneLine(htmlToText(d.html)).slice(0, 160)}</span>
          </button>
          {!scheduled && <Tool plain label="Discard draft" onClick={() => void discard(d)}><Trash2 /></Tool>}
        </li>
      ))}
    </ul>
  );
}
