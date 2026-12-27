import Link from 'next/link';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import type { MessageRow, ThreadRow } from '@/lib/types';
import { Attachment } from './Attachment';
import { MessageBody } from './MessageBody';
import { SendForm } from './SendForm';
import { ThreadActions } from './ThreadActions';
import { Time } from './Time';

/** Who a reply goes to: whoever last wrote, or whoever we last wrote to. */
function replyTo(messages: MessageRow[]): string {
  const theirs = messages.findLast((m) => !m.outgoing);
  return theirs ? (theirs.replyTo ?? theirs.fromAddr) : (messages.at(-1)?.toAddrs ?? '');
}

/** Everyone else on the latest email, for Reply all. */
function everyone(messages: MessageRow[], to: string, ours: string[]): string | undefined {
  const last = messages.at(-1);
  if (!last) return undefined;
  const all = [to, last.toAddrs, last.ccAddrs].join(',').split(/[,\s]+/).filter(Boolean);
  const others = all.filter(
    (a, i) =>
      !ours.includes(a.toLowerCase()) &&
      all.findIndex((b) => b.toLowerCase() === a.toLowerCase()) === i,
  );
  return others.length > to.split(',').length ? others.join(', ') : undefined;
}

export function Conversation({ thread, messages, addresses, back }: {
  thread: ThreadRow; messages: MessageRow[]; addresses: string[]; back: string;
}) {
  const to = replyTo(messages);
  return (
    <article className="convo">
      <div className="bar">
        <Link href={back} className="icon back" aria-label="Back to the list">
          <ArrowLeft size={18} aria-hidden />
        </Link>
        <ThreadActions id={thread.id} folder={thread.folder} unread={thread.unread} starred={thread.starred} back={back} />
      </div>
      <h2>{thread.subject || '(no subject)'}</h2>
      <ol className="messages">
        {messages.map((m) => (
          <li key={m.id} className={m.outgoing ? 'message mine' : 'message'}>
            <header>
              <div>
                <strong>{m.outgoing ? 'You' : m.fromName || m.fromAddr}</strong>
                <span className="addr">
                  {m.outgoing ? m.fromAddr : m.fromName && m.fromAddr} to {m.toAddrs}
                  {m.ccAddrs && `, copied to ${m.ccAddrs}`}
                </span>
              </div>
              <Time at={m.at} long />
            </header>
            {m.suspicious && (
              <p className="warning">
                <ShieldAlert size={18} aria-hidden />
                <span>This may not really be from {m.fromAddr}. Don&apos;t open links or send any details.</span>
              </p>
            )}
            <MessageBody text={m.text} html={m.html} files={m.attachments} />
            {m.attachments.length > 0 && (
              <ul className="files">
                {m.attachments.map((f) => (
                  <Attachment key={f.id} file={f} inBody={!!f.contentId && !!m.html?.includes(`cid:${f.contentId}`)} />
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
      <SendForm
        threadId={thread.id}
        addresses={addresses}
        from={thread.address}
        to={to}
        everyone={everyone(messages, to, addresses)}
      />
    </article>
  );
}
