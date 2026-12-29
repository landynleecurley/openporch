'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AlarmClock, Archive, Clock, EllipsisVertical, Inbox, Mail as MailIcon, MailOpen, OctagonAlert, Paperclip, Star, Trash2, VolumeX } from 'lucide-react';
import { type Target, deleteThreadsAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { toCode } from '@/lib/links';
import type { ListQuery } from '@/lib/mailbox';
import { shortAddress } from '@/lib/text';
import type { ThreadRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { longTime, sectionOf } from '@/lib/when';
import { useClock } from './Clock';
import { LabelChip } from './LabelChip';
import { LabelMenu } from './LabelMenu';
import { useMail, useWhere } from './Mail';
import { Time } from './Time';
import { Tool } from './Tool';
import { SnoozeMenu } from './WhenMenu';

/** How far a row has to be swiped before letting go archives it. */
const SWIPE = 90;

export function ThreadList({ threads, list, more, query, openId, addresses }: {
  threads: ThreadRow[];
  /** What the list shows, for changing everything in it. */
  list: ListQuery;
  /** There are other pages. */
  more: boolean;
  query: string; openId?: string;
  /** Yours. Each email says which one it came to when there's more than one. */
  addresses: string[];
}) {
  const mail = useMail();
  const clock = useClock();
  const { base } = useWhere();
  const [picked, setPicked] = useState<string[]>([]);
  const [everything, setEverything] = useState(false);
  const last = useRef<string | null>(null);
  const chosen = threads.filter((t) => picked.includes(t.id));
  const target: Target = everything ? list : chosen.map((t) => t.id);
  const bin = list.view === 'trash' || list.view === 'spam' ? list.view : null;

  // Snoozed ones are in the order they come back.
  const sections = new Map<string, ThreadRow[]>();
  for (const t of threads) {
    const name = list.view === 'snoozed' ? '' : sectionOf(t.at, clock);
    sections.set(name, [...sections.get(name) ?? [], t]);
  }

  const clear = () => { setPicked([]); setEverything(false); };
  const pick = (id: string, on: boolean, range: boolean) => {
    const ids = threads.map((t) => t.id);
    const [a, b] = [ids.indexOf(last.current ?? id), ids.indexOf(id)];
    const these = range && a >= 0 ? ids.slice(Math.min(a, b), Math.max(a, b) + 1) : [id];
    last.current = id;
    setEverything(false);
    setPicked((all) => (on ? [...new Set([...all, ...these])] : all.filter((p) => !these.includes(p))));
  };
  const act: typeof mail.act = (...args) => { mail.act(...args); clear(); };
  const erase = async (what: string[] | 'trash' | 'spam', title: string) => {
    if (!(await mail.confirm({ title, text: "This can't be undone.", yes: 'Delete for good', bad: true }))) return;
    clear();
    deleteThreadsAction(what).then(() => mail.toast({ text: 'Deleted for good.' }), () => mail.toast({ text: "That didn't work. Try again.", bad: true }));
  };

  return (
    <>
      {chosen.length > 0 ? (
        <div data-selected role="toolbar" aria-label="Selected conversations" className="sticky top-0 z-20 border-b bg-accent px-2 py-1.5 text-sm">
          <div className="flex items-center gap-3 pl-1.5">
            <Checkbox aria-label="Select all on this page" checked={chosen.length === threads.length || 'indeterminate'}
              onCheckedChange={() => (chosen.length === threads.length ? clear() : setPicked(threads.map((t) => t.id)))} />
            <strong className="font-medium">{everything ? 'All' : chosen.length} selected</strong>
            <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={clear}>Clear</Button>
          </div>
          <div className="flex flex-wrap *:text-foreground">
            {['inbox', 'all', 'sent', 'starred', 'label'].includes(list.view)
              ? <Tool label="Archive" keys="e" onClick={() => act(target, 'archive')}><Archive /></Tool>
              : <Tool label={bin === 'spam' ? 'Not spam' : 'Move to inbox'} onClick={() => act(target, 'inbox')}><Inbox /></Tool>}
            {bin !== 'spam' && <Tool label="Report spam" keys="!" onClick={() => act(target, 'spam')}><OctagonAlert /></Tool>}
            {bin !== 'trash' && <Tool label="Move to trash" keys="#" onClick={() => act(target, 'trash')}><Trash2 /></Tool>}
            {chosen.some((t) => t.unread)
              ? <Tool label="Mark as read" keys="I" onClick={() => act(target, 'read')}><MailOpen /></Tool>
              : <Tool label="Mark as unread" keys="U" onClick={() => act(target, 'unread')}><MailIcon /></Tool>}
            {!bin && <SnoozeMenu onPick={(at) => act(target, 'snooze', at)}><Tool label="Snooze" keys="b"><Clock /></Tool></SnoozeMenu>}
            <LabelMenu target={target} threads={chosen} />
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Tool label="More"><EllipsisVertical /></Tool></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => act(target, 'star')}>Add star</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => act(target, 'unstar')}>Remove star</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => act(target, 'mute')}>Mute</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => act(target, 'unread')}>Mark as unread</DropdownMenuItem>
                {bin && !everything && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onSelect={() => void erase(chosen.map((t) => t.id), `Delete ${chosen.length === 1 ? 'this conversation' : `these ${chosen.length} conversations`} for good?`)}>Delete for good</DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
          {more && chosen.length === threads.length && !everything && (
            <Button type="button" variant="link" size="sm" className="px-1.5" onClick={() => setEverything(true)}>Select everything in this list, not only this page</Button>
          )}
        </div>
      ) : threads.length > 0 && (
        <div className="flex justify-between border-b px-1.5 py-1 *:text-muted-foreground">
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="sm">Select</Button></DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {([
                ['All', () => true], ['Read', (t) => !t.unread], ['Unread', (t) => t.unread], ['Starred', (t) => t.starred], ['Not starred', (t) => !t.starred],
              ] satisfies [string, (t: ThreadRow) => boolean][]).map(([name, test]) => (
                <DropdownMenuItem key={name} onSelect={() => setPicked(threads.filter(test).map((t) => t.id))}>{name}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {bin ? (
            <Button type="button" variant="ghost" size="sm" onClick={() => void erase(bin, `Delete everything in ${bin === 'spam' ? 'Spam' : 'the trash'} for good?`)}>
              {bin === 'spam' ? 'Empty spam' : 'Empty trash'}
            </Button>
          ) : threads.some((t) => t.unread) && (
            <Button type="button" variant="ghost" size="sm" onClick={() => mail.act(list, 'read')}>Mark all as read</Button>
          )}
        </div>
      )}
      {bin && <p className="border-b px-4 py-2.5 text-sm text-muted-foreground">Emptied after 30 days.</p>}
      {[...sections].map(([name, rows]) => (
        <section key={name} aria-label={name || undefined}>
          {name && <h2 className="sticky top-(--header) z-5 bg-background px-4 pt-2.5 pb-1 text-xs font-medium text-muted-foreground">{name}</h2>}
          <ul>
            {rows.map((t) => (
              <Row key={t.id} thread={t} href={`${base}/${toCode(t.id)}${query}`} open={t.id === openId} addresses={addresses} view={list.view}
                picked={everything || picked.includes(t.id)} onPick={(on, range) => pick(t.id, on, range)} />
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function Row({ thread: t, href, open, picked, onPick, addresses, view }: {
  thread: ThreadRow; href: string; open: boolean; picked: boolean; onPick: (on: boolean, range: boolean) => void; addresses: string[]; view: ListQuery['view'];
}) {
  const mail = useMail();
  const row = useRef<HTMLLIElement>(null);
  const shift = useRef(false);
  const swipes = view === 'inbox';

  // Swiping sideways archives. React's own listeners can't stop the page from scrolling along.
  useEffect(() => {
    const el = row.current;
    if (!el || !swipes) return;
    let from: { x: number; y: number } | null = null;
    let moved = 0;
    const start = (e: TouchEvent) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; moved = 0; };
    const move = (e: TouchEvent) => {
      if (!from) return;
      const [x, y] = [e.touches[0].clientX - from.x, e.touches[0].clientY - from.y];
      if (!moved && Math.abs(y) > Math.abs(x)) { from = null; return; }
      if (!moved && Math.abs(x) < 12) return;
      e.preventDefault();
      moved = x;
      el.style.setProperty('--swipe', `${x}px`);
      el.dataset.swipe = Math.abs(x) > SWIPE ? 'ready' : 'moving';
    };
    const end = () => {
      if (Math.abs(moved) > SWIPE) mail.act([t.id], 'archive');
      el.style.removeProperty('--swipe');
      delete el.dataset.swipe;
      from = null;
      moved = 0;
    };
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: false });
    el.addEventListener('touchend', end);
    el.addEventListener('touchcancel', end);
    return () => {
      el.removeEventListener('touchstart', start);
      el.removeEventListener('touchmove', move);
      el.removeEventListener('touchend', end);
      el.removeEventListener('touchcancel', end);
    };
  }, [mail, swipes, t.id]);

  const clock = useClock();
  const waiting = t.snoozedUntil !== null && view === 'snoozed';
  return (
    <li ref={row} data-row data-unread={t.unread || undefined}
      className={cn(
        'group/row relative grid grid-cols-[2.5rem_minmax(0,1fr)] border-b bg-background hover:bg-muted has-[[data-thread][aria-current]]:bg-accent max-md:grid-cols-[2.75rem_minmax(0,1fr)]',
        'data-[swipe]:overflow-hidden data-[swipe]:bg-border data-[swipe=ready]:bg-primary data-[swipe]:*:translate-x-(--swipe)',
        picked && 'bg-accent', mail.acting.includes(t.id) && 'opacity-45',
      )}>
      <label className="grid cursor-pointer justify-end pt-3.5 pr-1.5 group-data-[density=compact]/shell:pt-2.5">
        <Checkbox checked={picked} aria-label={`Select ${t.subject || t.who}`} data-key="x" className="max-md:size-5"
          onClick={(e) => { shift.current = e.shiftKey; }} onCheckedChange={(on) => onPick(on === true, shift.current)} />
      </label>
      <Link href={href} prefetch={false} data-thread aria-current={open ? 'true' : undefined} draggable
        className="grid scroll-mt-[calc(var(--header)+2rem)] grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-0.5 py-3 pr-4 pl-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset group-data-[density=compact]/shell:py-2 group-data-[swipe]/row:bg-background"
        onDragStart={(e) => { e.dataTransfer.setData('application/x-thread', t.id); e.dataTransfer.effectAllowed = 'move'; }}>
        <span className="flex min-w-0 items-baseline gap-1.5">
          {t.unread && <span className="sr-only">Unread. </span>}
          <span className="truncate group-data-[unread]/row:font-semibold">{t.who}</span>
          {(t.count ?? 1) > 1 && <small aria-label={`${t.count} emails`} className="text-xs text-muted-foreground tabular-nums">{t.count}</small>}
          {t.hasDraft && <span className="text-xs text-destructive">Draft</span>}
        </span>
        <span className="flex items-center gap-1 justify-self-end text-xs text-muted-foreground group-data-[unread]/row:font-semibold group-data-[unread]/row:text-primary">
          {t.muted && <VolumeX className="size-3.5" aria-label="Muted" />}
          {waiting ? <><AlarmClock className="size-3.5" aria-label="Comes back" /><Time at={t.snoozedUntil!} long className="inline-block first-letter:uppercase" /></> : <Time at={t.at} />}
        </span>
        <span className="col-span-2 flex gap-3">
          <span className="min-w-0 flex-1 truncate group-data-[unread]/row:font-semibold">
            {t.labels.map((l) => <LabelChip key={l.id} label={l} className="mr-1.5 px-1.5 py-0 align-[1px]" />)}
            {t.subject || '(no subject)'}
          </span>
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground group-data-[density=compact]/shell:mr-7">
            {t.snoozedUntil !== null && !waiting && <AlarmClock className="size-3.5 shrink-0" aria-label={`Was snoozed until ${longTime(t.snoozedUntil, clock)}`} />}
            {addresses.length > 1 && <span className="max-w-28 truncate">{shortAddress(t.address, addresses)}</span>}
            {t.hasFiles && <Paperclip className="size-3.5 shrink-0" role="img" aria-label="Has attachments" />}
          </span>
        </span>
        <span className="col-span-2 mr-8 min-h-5 truncate text-muted-foreground group-data-[density=compact]/shell:hidden">{t.snippet}</span>
      </Link>
      <Tool plain label={t.starred ? 'Remove star' : 'Star'} keys="s" aria-pressed={t.starred} size="icon-sm" className="absolute right-2 bottom-1 max-md:right-0.5 max-md:bottom-0 group-data-[density=compact]/shell:bottom-0"
        onClick={() => mail.act([t.id], t.starred ? 'unstar' : 'star')}>
        <Star fill={t.starred ? 'currentColor' : 'none'} />
      </Tool>
      {/* Over the end of the text, so the date stays readable. */}
      <div className="absolute right-9 bottom-1 hidden bg-inherit [mask-image:linear-gradient(to_right,transparent,black_1.5rem)] pl-6 group-data-[density=compact]/shell:bottom-0 group-hover/row:flex group-has-focus-visible/row:flex has-aria-expanded:flex">
        {view === 'trash' || view === 'spam' || view === 'archive'
          ? <Tool plain size="icon-sm" label={view === 'spam' ? 'Not spam' : 'Move to inbox'} onClick={() => mail.act([t.id], 'inbox')}><Inbox /></Tool>
          : <Tool plain size="icon-sm" label="Archive" keys="e" onClick={() => mail.act([t.id], 'archive')}><Archive /></Tool>}
        {view !== 'trash' && <Tool plain size="icon-sm" label="Move to trash" keys="#" onClick={() => mail.act([t.id], 'trash')}><Trash2 /></Tool>}
        <Tool plain size="icon-sm" label={t.unread ? 'Mark as read' : 'Mark as unread'} keys={t.unread ? 'I' : 'U'} onClick={() => mail.act([t.id], t.unread ? 'read' : 'unread')}>{t.unread ? <MailOpen /> : <MailIcon />}</Tool>
        {view !== 'trash' && view !== 'spam' && (
          <SnoozeMenu onPick={(at) => mail.act([t.id], 'snooze', at)}><Tool plain size="icon-sm" label="Snooze" keys="b"><Clock /></Tool></SnoozeMenu>
        )}
      </div>
    </li>
  );
}
