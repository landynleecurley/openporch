'use client';

import { useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Archive, Inbox, MailOpen, Star, Trash2 } from 'lucide-react';
import { changeThreadAction, deleteThreadAction } from '@/app/actions';
import type { Change } from '@/lib/mailbox';

export function ThreadActions({ id, folder, unread, starred, back }: {
  id: string; folder: string; unread: boolean; starred: boolean; back: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();

  // Opening it is reading it. Only once, so "Mark unread" sticks.
  useEffect(() => {
    if (unread) void changeThreadAction(id, 'read');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const change = (to: Change, leave: boolean) =>
    start(async () => {
      await changeThreadAction(id, to);
      if (leave) router.push(back);
    });

  return (
    <div className="actions">
      <button type="button" className="icon" disabled={pending} aria-pressed={starred} aria-label="Star" title="Star"
        onClick={() => change(starred ? 'unstar' : 'star', false)}>
        <Star size={18} fill={starred ? 'currentColor' : 'none'} aria-hidden />
      </button>
      <button type="button" className="icon" disabled={pending} aria-label="Mark unread" title="Mark unread"
        onClick={() => change('unread', true)}>
        <MailOpen size={18} aria-hidden />
      </button>
      {folder === 'inbox' || folder === 'sent' ? (
        <button type="button" className="icon" disabled={pending} aria-label="Archive" title="Archive"
          onClick={() => change('archive', true)}>
          <Archive size={18} aria-hidden />
        </button>
      ) : (
        <button type="button" className="icon" disabled={pending} aria-label="Move to inbox" title="Move to inbox"
          onClick={() => change('inbox', true)}>
          <Inbox size={18} aria-hidden />
        </button>
      )}
      {folder === 'trash' ? (
        <button type="button" className="btn danger" disabled={pending}
          onClick={() => {
            if (confirm('Delete this conversation for good? This cannot be undone.')) start(() => deleteThreadAction(id));
          }}>
          Delete for good
        </button>
      ) : (
        <button type="button" className="icon" disabled={pending} aria-label="Move to trash" title="Move to trash"
          onClick={() => change('trash', true)}>
          <Trash2 size={18} aria-hidden />
        </button>
      )}
    </div>
  );
}
