'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ChevronLeft, ChevronRight, ChevronsDownUp, ChevronsUpDown, Forward, Reply, ReplyAll, Star, X } from 'lucide-react';
import { startForwardAction } from '@/app/writing';
import { Button } from '@/components/ui/button';
import { FieldError } from '@/components/ui/field';
import { forwardSubject, replySubject } from '@/lib/text';
import { placeLink } from '@/lib/links';
import type { Draft, MessageRow, ThreadRow } from '@/lib/types';
import { sayWhen } from '@/lib/when';
import { LabelChip } from './LabelChip';
import { type Start, newId, useMail, useWhere, withSignature } from './Mail';
import { Message } from './Message';
import { ThreadActions } from './ThreadActions';
import { Tool } from './Tool';
import { Writer } from './Writer';

const list = (s: string) => s.split(/[,\s]+/).filter(Boolean);

/** Who gets a reply. Replying to all keeps everyone where they were, minus you. */
function recipients(m: MessageRow, all: boolean, ours: string[]): { to: string; cc: string } {
  const main = m.outgoing ? list(m.toAddrs) : [m.replyTo ?? m.fromAddr];
  const seen = new Set(main.map((a) => a.toLowerCase()));
  const others = (addresses: string) =>
    list(addresses).filter((a) => {
      const key = a.toLowerCase();
      if (ours.includes(key) || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  if (!all) return { to: main.join(', '), cc: '' };
  return { to: [...main, ...(m.outgoing ? [] : others(m.toAddrs))].join(', '), cc: others(m.ccAddrs).join(', ') };
}

/** Longer conversations than this start with their middle left out. */
const LONG = 6;

export function Conversation({ thread, messages, draft, back, newer, older }: {
  thread: ThreadRow; messages: MessageRow[]; draft: Draft | null; back: string;
  /** The ones above and below it in the list. */
  newer?: string; older?: string;
}) {
  const mail = useMail();
  const { user } = useWhere();
  const [writing, setWriting] = useState<Start | null>(draft);
  const [failed, setFailed] = useState(false);
  const writer = useRef<HTMLDivElement>(null);
  /** Set by the button that opens or folds every email. */
  const [all, setAll] = useState<{ open: boolean } | null>(null);
  const [whole, setWhole] = useState(false);
  const left = whole || messages.length <= LONG ? 0 : messages.length - 3;
  // The newest is open, and the one before it when that's new too.
  const starts = (i: number) => i === messages.length - 1 || (thread.unread && i === messages.length - 2 && !messages[i].outgoing);
  const names = new Map(messages.map((m) => [m.fromAddr.toLowerCase(), m.outgoing ? '' : m.fromName]));
  for (const [address, name] of names) if (!name) names.delete(address);
  const elsewhere = writing !== null && mail.writing.includes(writing.id);
  // What the buttons at the bottom answer: the last thing someone else wrote.
  const last = messages.findLast((m) => !m.outgoing) ?? messages.at(-1)!;
  const everyone = recipients(last, true, mail.addresses);
  const hasOthers = list(`${everyone.to},${everyone.cc}`).length > list(recipients(last, false, mail.addresses).to).length;

  const reply = async (m: MessageRow, how: 'reply' | 'all' | 'forward') => {
    setFailed(false);
    const from = mail.addresses.includes(thread.address) ? thread.address : mail.addresses[0];
    const start: Start = {
      id: newId(), kind: how === 'forward' ? 'forward' : 'reply', threadId: thread.id, quoteOf: m.id, quote: true, from: from ?? '',
      ...(how === 'forward' ? { to: '', cc: '' } : recipients(m, how === 'all', mail.addresses)), bcc: '',
      subject: (how === 'forward' ? forwardSubject : replySubject)(thread.subject || '(no subject)'),
      html: withSignature(mail.prefs.signatures[from]), error: null, files: [],
    };
    if (how !== 'forward') return setWriting(start);
    // The files come along, and those are on the server.
    const ready = await startForwardAction(start).catch(() => null);
    if (ready) setWriting(ready);
    else setFailed(true);
  };
  const writingId = writing?.id;
  useEffect(() => {
    if (writingId && writingId !== draft?.id) writer.current?.scrollIntoView({ block: 'nearest' });
  }, [writingId, draft?.id]);

  const everything = (open: boolean) => { setAll({ open }); setWhole(true); };
  const buttons = 'max-md:flex-1 max-md:px-2';
  const toAll = <Button type="button" variant={mail.prefs.replyAll ? 'default' : 'outline'} className={buttons} data-key="a" onClick={() => void reply(last, 'all')}><ReplyAll />Reply all</Button>;

  return (
    <article data-convo data-next={older ?? newer} className="@container min-h-0 min-w-0 overflow-y-auto print:overflow-visible">
      <div className="flex min-h-full flex-col">
        <div data-convo-bar className="sticky top-0 z-10 flex h-14 shrink-0 items-center border-b bg-background px-2 md:px-4 print:hidden">
          <Tool asChild label="Back to the list" keys="u" className="md:hidden"><Link href={back}><ArrowLeft /></Link></Tool>
          {/* Opening the rest first: their pictures and letters need a moment. */}
          <ThreadActions thread={thread} back={back} onPrint={() => { everything(true); setTimeout(() => print(), 700); }} />
          {(newer || older) && (
            <div className="ml-auto flex max-md:hidden">
              <Step href={newer} label="Newer" keys="k"><ChevronLeft /></Step>
              <Step href={older} label="Older" keys="j"><ChevronRight /></Step>
            </div>
          )}
        </div>
        <div className="mx-auto w-full max-w-3xl px-4 pb-8 max-md:flex-1 md:px-7">
          <div className="flex items-start gap-1 pt-5 pb-2 md:pt-6">
            <h2 className="min-w-0 flex-1 text-xl/snug font-semibold tracking-tight text-balance wrap-anywhere @lg:text-2xl/snug">{thread.subject || '(no subject)'}</h2>
            <div className="-mr-2 flex shrink-0 max-md:-mt-1.5 print:hidden">
              {messages.length > 2 && (all?.open
                ? <Tool label="Fold all emails" size="icon-sm" onClick={() => everything(false)}><ChevronsDownUp /></Tool>
                : <Tool label="Open all emails" size="icon-sm" onClick={() => everything(true)}><ChevronsUpDown /></Tool>)}
              <Tool label={thread.starred ? 'Remove star' : 'Star'} keys="s" size="icon-sm" disabled={mail.acting.includes(thread.id)} aria-pressed={thread.starred}
                onClick={() => mail.act([thread.id], thread.starred ? 'unstar' : 'star')}><Star fill={thread.starred ? 'currentColor' : 'none'} /></Tool>
            </div>
          </div>
          {(thread.labels.length > 0 || thread.muted || (thread.snoozedUntil ?? 0) > 0) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pb-2 text-sm text-muted-foreground">
              {thread.labels.map((l) => (
                <LabelChip key={l.id} label={l} className="h-6 gap-0.5 pr-0.5">
                  <Link href={placeLink({ user, folder: 'label', name: l.name })}>{l.name}</Link>
                  <button type="button" aria-label={`Remove label ${l.name}`} className="grid size-5 place-items-center rounded-full outline-none hover:bg-label/20 focus-visible:ring-2 focus-visible:ring-ring print:hidden" onClick={() => mail.label([thread.id], l.id, false)}><X className="size-3" /></button>
                </LabelChip>
              ))}
              {thread.muted && <span>Muted</span>}
              {thread.snoozedUntil && <Snooze until={thread.snoozedUntil} />}
            </div>
          )}
          <ol>
            {messages.map((m, i) => {
              if (i > 0 && i <= left) {
                return i > 1 ? null : (
                  <li key="left" className="border-b py-2">
                    <Button type="button" variant="ghost" size="sm" className="-ml-2 text-muted-foreground" onClick={() => setWhole(true)}><ChevronsUpDown />Show {left} more emails</Button>
                  </li>
                );
              }
              return (
                <Message key={m.id} message={m} folded={!starts(i)} all={all} foldable={messages.length > 1} names={names}
                  onReply={(...args) => void reply(...args)} spam={thread.folder === 'spam'} onSpam={() => mail.act([thread.id], 'spam')} />
              );
            })}
          </ol>
          <div ref={writer}>
            {writing && !elsewhere && <Writer key={writing.id} start={writing} onClose={() => setWriting(null)} />}
            {elsewhere && <p className="mt-5 text-sm text-muted-foreground">You&apos;re writing your reply in the window below.</p>}
          </div>
          {failed && <FieldError className="mt-3">That didn&apos;t work. Try again.</FieldError>}
        </div>
        {!writing && (
          <div className="sticky bottom-0 border-t bg-background pb-(--bar) md:static md:border-0 md:pb-12 print:hidden">
            <div className="mx-auto flex max-w-3xl gap-2 px-4 py-2.5 md:px-7 md:py-0">
              {hasOthers && mail.prefs.replyAll && toAll}
              <Button type="button" variant={hasOthers && mail.prefs.replyAll ? 'outline' : 'default'} className={buttons} data-key="r" onClick={() => void reply(last, 'reply')}><Reply />Reply</Button>
              {hasOthers && !mail.prefs.replyAll && toAll}
              <Button type="button" variant="outline" className={buttons} data-key="f" onClick={() => void reply(messages.at(-1)!, 'forward')}><Forward />Forward</Button>
            </div>
          </div>
        )}
      </div>
    </article>
  );
}

function Step({ href, label, keys, children }: { href?: string; label: string; keys: string; children: React.ReactNode }) {
  if (!href) return <Tool plain label={label} disabled>{children}</Tool>;
  return <Tool asChild label={label} keys={keys}><Link href={href} prefetch={false}>{children}</Link></Tool>;
}

function Snooze({ until }: { until: number }) {
  const [now] = useState(() => Date.now());
  return <span suppressHydrationWarning>{until > now ? `Snoozed until ${sayWhen(until)}` : `Back from its snooze since ${sayWhen(until)}`}</span>;
}
