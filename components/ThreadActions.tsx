'use client';

import { useEffect, useTransition } from 'react';
import { Archive, Clock, EllipsisVertical, Inbox, Mail as MailIcon, OctagonAlert, Star, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { changeThreadsAction, deleteThreadsAction } from '@/app/actions';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import type { ThreadRow } from '@/lib/types';
import { LabelMenu } from './LabelMenu';
import { useMail } from './Mail';
import { Tool } from './Tool';
import { SnoozeMenu } from './WhenMenu';

/** The buttons above an open conversation. */
export function ThreadActions({ thread: t, back }: { thread: ThreadRow; back: string }) {
  const mail = useMail();
  const router = useRouter();
  const [pending, start] = useTransition();
  const { id, folder } = t;
  const bin = folder === 'trash' || folder === 'spam';
  const busy = pending || mail.acting.includes(id);

  // Opening it is reading it. Only once, so "Mark as unread" sticks.
  useEffect(() => {
    if (t.unread) void changeThreadsAction([id], 'read');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const erase = async () => {
    if (!(await mail.confirm({ title: 'Delete this conversation for good?', text: "This can't be undone.", yes: 'Delete for good', bad: true }))) return;
    start(async () => {
      await deleteThreadsAction([id]);
      router.push(back);
    });
  };

  return (
    <div className="flex items-center max-md:ml-auto">
      <Tool label={t.starred ? 'Remove star' : 'Star'} keys="s" disabled={busy} aria-pressed={t.starred} onClick={() => mail.act([id], t.starred ? 'unstar' : 'star')}><Star fill={t.starred ? 'currentColor' : 'none'} /></Tool>
      {folder === 'inbox' || folder === 'sent'
        ? <Tool label="Archive" keys="e" disabled={busy} onClick={() => mail.act([id], 'archive')}><Archive /></Tool>
        : <Tool label={folder === 'spam' ? 'Not spam' : 'Move to inbox'} disabled={busy} onClick={() => mail.act([id], 'inbox')}><Inbox /></Tool>}
      {!bin && <Tool label="Report spam" keys="!" disabled={busy} className="max-sm:hidden" onClick={() => mail.act([id], 'spam')}><OctagonAlert /></Tool>}
      {folder !== 'trash' && <Tool label="Move to trash" keys="#" disabled={busy} onClick={() => mail.act([id], 'trash')}><Trash2 /></Tool>}
      <Tool label="Mark as unread" keys="U" disabled={busy} onClick={() => mail.act([id], 'unread')}><MailIcon /></Tool>
      {!bin && <SnoozeMenu onPick={(at) => mail.act([id], 'snooze', at)}><Tool label="Snooze" keys="b" disabled={busy}><Clock /></Tool></SnoozeMenu>}
      <LabelMenu target={[id]} threads={[t]} />
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Tool label="More" disabled={busy}><EllipsisVertical /></Tool></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!bin && <DropdownMenuItem className="sm:hidden" onSelect={() => mail.act([id], 'spam')}>Report spam</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => mail.act([id], t.muted ? 'unmute' : 'mute')}>{t.muted ? 'Unmute' : 'Mute'}</DropdownMenuItem>
          {/* After the menu has gone, so it isn't printed. */}
          <DropdownMenuItem onSelect={() => setTimeout(() => print(), 250)}>Print</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => router.push(`/mail/settings/organizing?filter=${encodeURIComponent(`from:${t.who.includes(' ') ? `"${t.who}"` : t.who}`)}`)}>Filter messages like this</DropdownMenuItem>
          {bin && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => void erase()}>Delete for good</DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <button type="button" hidden data-key="m" onClick={() => mail.act([id], t.muted ? 'unmute' : 'mute')} />
    </div>
  );
}
