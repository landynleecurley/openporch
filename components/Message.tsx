'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { EllipsisVertical, MailMinus, ShieldAlert } from 'lucide-react';
import { blockSenderAction, unsubscribeAction } from '@/app/actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { oneLine, splitQuoted, unsubscribeWay } from '@/lib/text';
import type { MessageRow } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Attachment } from './Attachment';
import { useMail } from './Mail';
import { MessageBody } from './MessageBody';
import { SaveLink } from './SaveLink';
import { Time } from './Time';
import { Tool } from './Tool';

/** One email in a conversation. Older ones in a long conversation start folded. */
export function Message({ message: m, folded, onReply }: {
  message: MessageRow; folded: boolean; onReply: (m: MessageRow, how: 'reply' | 'all' | 'forward') => void;
}) {
  const mail = useMail();
  const router = useRouter();
  const [open, setOpen] = useState(!folded);
  const way = m.suspicious ? null : unsubscribeWay(m.unsubscribe, m.unsubscribeClick);
  const name = m.outgoing ? 'You' : m.fromName || m.fromAddr;

  const unsubscribe = async () => {
    if (way?.way !== 'page' && !(await mail.confirm({ title: 'Stop getting mail from this list?', text: `${name} will be asked to take you off it.`, yes: 'Unsubscribe' }))) return;
    const result = await unsubscribeAction(m.id).catch(() => ({ error: "That didn't work. Try again.", page: undefined }));
    if (result.error !== undefined) return mail.toast({ text: result.error, bad: true });
    const { page } = result;
    if (page) mail.toast({ text: 'This sender wants you to do it on their own page.', action: { name: 'Open it', run: () => openPage(page) }, seconds: 20 });
    else mail.toast({ text: 'Asked them to take you off the list. It can take a few days.' });
  };
  const openPage = (url: string) => void window.open(url, '_blank', 'noopener,noreferrer');

  const block = () => blockSenderAction(m.fromAddr, true).then(
    () => mail.toast({ text: `New mail from ${m.fromAddr} goes to Spam.`, action: { name: 'Undo', run: () => void blockSenderAction(m.fromAddr, false) } }),
    () => mail.toast({ text: "That didn't work. Try again.", bad: true }),
  );

  if (!open) {
    return (
      <li className="border-b">
        <button type="button" aria-expanded={false} onClick={() => setOpen(true)}
          className="grid min-h-12 w-full grid-cols-[minmax(4.5rem,9rem)_minmax(0,1fr)_auto] items-center gap-3.5 text-left text-sm outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-md:grid-cols-[minmax(4.5rem,6rem)_minmax(0,1fr)_auto]">
          <span className="truncate font-medium">{name}</span>
          <span className="truncate text-muted-foreground print:whitespace-normal">{oneLine(splitQuoted(m.text).fresh).slice(0, 160)}</span>
          <span className="text-xs text-muted-foreground"><Time at={m.at} long /></span>
        </button>
      </li>
    );
  }
  return (
    <li className={cn('border-b py-5', m.outgoing && 'border-l-2 border-l-primary/30 pl-4')}>
      <header className="mb-3 flex justify-between gap-4 text-sm">
        <div className="min-w-0">
          <span className="text-[15px] font-medium">{name}</span>
          {way && <Button type="button" variant="link" size="xs" className="text-muted-foreground print:hidden" onClick={() => void unsubscribe()}><MailMinus />Unsubscribe</Button>}
          <span className="block text-xs/relaxed text-muted-foreground wrap-anywhere">
            {m.outgoing ? m.fromAddr : m.fromName && m.fromAddr} to {m.toAddrs}
            {m.ccAddrs && `, copied to ${m.ccAddrs}`}
            {m.bccAddrs && `, blind copy to ${m.bccAddrs}`}
          </span>
        </div>
        <div className="flex shrink-0 items-start gap-0.5">
          <span className="pt-0.5 text-xs text-muted-foreground"><Time at={m.at} long /></span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Tool plain size="icon-sm" label="More about this email" className="-mt-1.5 -mr-2 print:hidden"><EllipsisVertical /></Tool></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-w-80">
              <DropdownMenuItem onSelect={() => onReply(m, 'reply')}>Reply</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onReply(m, 'all')}>Reply all</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onReply(m, 'forward')}>Forward</DropdownMenuItem>
              <DropdownMenuSeparator />
              {!m.outgoing && (
                <>
                  <DropdownMenuItem onSelect={() => router.push(`/mail/settings/organizing?filter=${encodeURIComponent(`from:${m.fromAddr}`)}`)}>Filter messages like this</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void block()}><span className="truncate">Block {m.fromAddr}</span></DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem onSelect={() => setTimeout(() => print(), 250)}>Print</DropdownMenuItem>
              <DropdownMenuItem asChild><a href={`/original/${m.id}`} target="_blank" rel="noopener">Show original</a></DropdownMenuItem>
              <DropdownMenuItem asChild><SaveLink href={`/original/${m.id}?download`} name={`${m.subject.slice(0, 80) || 'email'}.eml`} type="message/rfc822">Download email</SaveLink></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      {m.suspicious && (
        <Alert variant="destructive" className="mb-3.5">
          <ShieldAlert />
          <AlertDescription>This may not really be from {m.fromAddr}. Don&apos;t open links or send any details.</AlertDescription>
        </Alert>
      )}
      {m.undelivered && <Alert variant="destructive" className="mb-3.5"><ShieldAlert /><AlertDescription>This didn&apos;t reach {m.undelivered}.</AlertDescription></Alert>}
      <MessageBody text={m.text} html={m.html} files={m.attachments} always={mail.prefs.pictures && !m.suspicious} />
      {m.attachments.length > 0 && (
        <ul className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(min(100%,15.5rem),1fr))] gap-3.5 text-sm">
          {m.attachments.map((f) => (
            <Attachment key={f.id} file={f} inBody={!!f.contentId && !!m.html?.includes(`cid:${f.contentId}`)} />
          ))}
        </ul>
      )}
    </li>
  );
}
