'use client';

import { createContext, use, useCallback, useMemo, useRef, useState, useTransition } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { toast as show } from 'sonner';
import { type Target, changeThreadsAction, labelThreadsAction, restoreThreadsAction } from '@/app/actions';
import { sendStatusAction, takeBackAction } from '@/app/writing';
import { Toaster } from '@/components/ui/sonner';
import { placeLink, readPlace } from '@/lib/links';
import type { Change } from '@/lib/mailbox';
import type { Draft, Label, Prefs, Template } from '@/lib/types';
import { longTime, myClock } from '@/lib/when';
import { type Question, useQuestion } from './useQuestion';
import { Writer } from './Writer';

/* What every part of the mail screens shares: your labels and choices, messages with Undo, and writing windows. */

/** A draft as the writing window needs it. */
export type Start = Omit<Draft, 'state' | 'sendAt' | 'at'>;

type Toast = { text: string; bad?: boolean; action?: { name: string; run: () => void }; seconds?: number };
type Data = {
  /** What people you email see, and your photo's address if you added one. */
  name: string; photo: string | null; addresses: string[]; labels: Label[]; templates: Template[]; prefs: Prefs };
type Mail = Data & {
  toast: (t: Toast) => void;
  /** Asks before doing something. True for yes. */
  confirm: (q: Omit<Question, 'typed'>) => Promise<boolean>;
  /** Asks for a line of text. Null when they'd rather not. */
  prompt: (q: Question & { typed: string }) => Promise<string | null>;
  /** Changes conversations, says so, and offers to undo it. */
  act: (target: Target, change: Change, until?: number) => void;
  label: (target: Target, label: string, on: boolean) => void;
  /** Conversations being changed right now. */
  acting: string[];
  undoLast: () => void;
  /** Opens a writing window. */
  write: (start?: Partial<Start>) => void;
  /** Drafts that are open in a window. */
  writing: string[];
  /** Follows an email after Send. */
  sent: (id: string, wait: number, at?: number) => void;
};

const Context = createContext<Mail | null>(null);
export function useMail(): Mail {
  const mail = use(Context);
  if (!mail) throw new Error('Not inside the mail screens');
  return mail;
}

/** Which list you're in, which conversation is open, and the way back. */
export function useWhere() {
  const parts = usePathname().split('/').slice(2);
  const query = useSearchParams().toString();
  const place = readPlace(parts);
  // Settings and the like aren't lists, so the way back is the inbox.
  const base = placeLink({ folder: 'inbox', ...place, thread: undefined });
  return { folder: place?.folder ?? parts[0], user: place?.user, name: place?.name, thread: place?.thread, base, back: base + (query && place ? `?${query}` : '') };
}

/** What a new email starts with: room to write, then your signature. */
export const withSignature = (signature: string | undefined) =>
  signature ? `<div><br></div><div><br></div><div class="signature">${signature}</div>` : '';

/** Also works where the page isn't served securely, like a phone on the same network. */
export function newId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64;
  b[8] = (b[8] & 63) | 128;
  const hex = [...b].map((n) => n.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
}

const SAID: Record<Change, [one: string, many: string]> = {
  read: ['Marked as read.', 'marked as read.'],
  unread: ['Marked as unread.', 'marked as unread.'],
  star: ['Starred.', 'starred.'],
  unstar: ['Star removed.', 'no longer starred.'],
  archive: ['Archived.', 'archived.'],
  inbox: ['Moved to the inbox.', 'moved to the inbox.'],
  spam: ['Reported as spam. New mail from this sender goes to Spam.', 'reported as spam.'],
  trash: ['Moved to the trash.', 'moved to the trash.'],
  mute: ['Muted. New replies skip the inbox.', 'muted.'],
  unmute: ['No longer muted.', 'no longer muted.'],
  snooze: ['Snoozed', 'snoozed'],
};
const NOT_SPAM = ["Moved to the inbox. Mail from this sender won't go to Spam.", 'moved to the inbox.'];
/** After these you're back at the list. */
const LEAVES: Change[] = ['unread', 'archive', 'inbox', 'spam', 'trash', 'mute', 'snooze'];

export function MailProvider({ children, ...data }: Data & { children: React.ReactNode }) {
  const router = useRouter();
  const { thread, back, user } = useWhere();
  const { ask, dialog } = useQuestion();
  const [acting, setActing] = useState<string[]>([]);
  const [windows, setWindows] = useState<{ start: Start; small: boolean; large: boolean }[]>([]);
  const [, startAct] = useTransition();
  /** The message that's showing, and how to undo what it says. */
  const note = useRef<{ id: string | number; undo?: () => void } | null>(null);

  const toast = useCallback(({ text, bad, action, seconds = 8 }: Toast) => {
    if (note.current) show.dismiss(note.current.id);
    const run = () => { note.current = null; action?.run(); };
    const id = (bad ? show.error : show)(text, { duration: seconds * 1000, action: action && { label: action.name, onClick: run } });
    note.current = { id, undo: action?.name === 'Undo' ? run : undefined };
  }, []);
  const undoLast = useCallback(() => {
    if (!note.current?.undo) return;
    show.dismiss(note.current.id);
    note.current.undo();
  }, []);
  const confirm = useCallback(async (q: Omit<Question, 'typed'>) => (await ask(q)) !== null, [ask]);

  const failed = useCallback(() => toast({ text: "That didn't work. Check your connection and try again.", bad: true }), [toast]);

  const act = useCallback((target: Target, change: Change, until?: number) => {
    const ids = Array.isArray(target) ? target : [];
    setActing(ids);
    startAct(async () => {
      try {
        const { count: n, before } = await changeThreadsAction(target, change, until);
        if (thread && LEAVES.includes(change) && (!Array.isArray(target) || ids.includes(thread))) {
          const next = data.prefs.next && change !== 'unread' ? document.querySelector<HTMLElement>('[data-convo]')?.dataset.next : undefined;
          router.push(next ?? back);
        }
        const [one, many] = change === 'inbox' && before[0]?.folder === 'spam' ? NOT_SPAM : SAID[change];
        const until_ = change === 'snooze' && until ? ` until ${longTime(until, myClock())}.` : '';
        const isStar = change === 'star' || change === 'unstar';
        if (n === 0) toast({ text: 'Nothing to change.' });
        else if (n > 1 || !isStar) {
          toast({
            text: (n === 1 ? one : `${n.toLocaleString('en-US')} conversations ${many}`) + until_,
            action: before.length > 0 ? {
              name: 'Undo',
              run: () => startAct(async () => {
                try {
                  await restoreThreadsAction(before);
                  toast({ text: 'Undone.', seconds: 3 });
                } catch { failed(); }
              }),
            } : undefined,
          });
        }
      } catch { failed(); }
      setActing([]);
    });
  }, [back, data.prefs.next, failed, router, thread, toast]);

  const label = useCallback((target: Target, id: string, on: boolean) => {
    startAct(async () => {
      try { await labelThreadsAction(target, id, on); } catch { failed(); }
    });
  }, [failed]);

  const write = useCallback((start: Partial<Start> = {}) => {
    const from = start.from || data.addresses[user ?? 0] || data.addresses[0];
    if (!from) return router.push('/mail/settings/profile');
    const full: Start = {
      id: newId(), kind: 'new', threadId: null, quoteOf: null, quote: true, from, to: '', cc: '', bcc: '', subject: '', error: null, files: [],
      ...start,
      html: start.html ?? withSignature(data.prefs.signatures[from]),
    };
    setWindows((all) => {
      if (all.some((w) => w.start.id === full.id)) return all.map((w) => (w.start.id === full.id ? { ...w, small: false } : w));
      // Three fit side by side. The oldest is saved in Drafts.
      return [...all.map((w) => ({ ...w, large: false })), { start: full, small: false, large: false }].slice(-3);
    });
  }, [data.addresses, data.prefs.signatures, router, user]);

  const sent = useCallback((id: string, wait: number, at?: number) => {
    const undo = { name: 'Undo', run: () => void takeBackAction(id).then(
      (draft) => {
        if (draft) { stopped = true; write(draft); toast({ text: 'Back in your drafts.', seconds: 3 }); }
        else toast({ text: 'Too late: it has already gone.', bad: true });
      }, failed) };
    let stopped = false;
    if (at) return toast({ text: `Scheduled for ${longTime(at, myClock())}.`, action: undo });
    toast({ text: wait > 0 ? 'Sent.' : 'Sending…', action: wait > 0 ? undo : undefined, seconds: wait + 20 });
    const check = async (tries: number) => {
      if (stopped) return;
      const status = await sendStatusAction(id).catch(() => null);
      if (stopped || status?.state === 'gone') return;
      if (status?.state === 'sent') {
        toast(status.undelivered
          ? { text: `Sent, but not to ${status.undelivered}.`, bad: true, seconds: 20 }
          : { text: 'Sent.', action: { name: 'View', run: () => router.push(placeLink({ folder: 'sent', thread: status.thread })) }, seconds: 5 });
      } else if (status?.state === 'failed') {
        toast({ text: `Not sent. ${status.error}`, bad: true, action: { name: 'Open Drafts', run: () => router.push(placeLink({ folder: 'drafts' })) }, seconds: 60 });
      } else if (tries > 0) setTimeout(check, 1500, tries - 1);
      else toast({ text: 'This is taking a while. Check Sent and Drafts in a moment.', bad: true, seconds: 20 });
    };
    setTimeout(check, wait * 1000 + 400, 20);
  }, [failed, router, toast, write]);

  const value = useMemo<Mail>(() => ({
    ...data, toast, confirm, prompt: ask, undoLast, act, label, acting, write, sent, writing: windows.map((w) => w.start.id),
  }), [data, toast, confirm, ask, undoLast, act, label, acting, write, sent, windows]);

  const change = (id: string, to: Partial<{ small: boolean; large: boolean }> | null) =>
    setWindows((all) => (to ? all.map((w) => (w.start.id === id ? { ...w, ...to } : w)) : all.filter((w) => w.start.id !== id)));

  return (
    <Context value={value}>
      {children}
      <div className="pointer-events-none fixed right-5 bottom-0 z-30 flex flex-row-reverse items-end gap-3 max-md:inset-0 max-md:block print:hidden">
        {windows.map(({ start, small, large }) => (
          <Writer key={start.id} start={start} small={small} large={large}
            onSize={(size) => change(start.id, size)} onClose={() => change(start.id, null)} />
        ))}
      </div>
      {dialog}
      <Toaster position="bottom-left" theme={data.prefs.theme} closeButton />
    </Context>
  );
}
