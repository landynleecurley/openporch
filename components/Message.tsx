'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown, EllipsisVertical, MailMinus, Paperclip, Reply, ReplyAll, ShieldAlert } from 'lucide-react';
import { blockSenderAction, unsubscribeAction } from '@/app/actions';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { oneLine, shortAddress, splitQuoted, unsubscribeWay } from '@/lib/text';
import type { MessageRow } from '@/lib/types';
import { Attachments } from './Attachments';
import { CopyButton } from './CopyButton';
import { Face, YourFace } from './Face';
import { useMail } from './Mail';
import { MessageBody } from './MessageBody';
import { SaveLink } from './SaveLink';
import { Time } from './Time';
import { Tool } from './Tool';

const list = (s: string) => s.split(/[,\s]+/).filter(Boolean);
const HEAD = 'grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-center gap-x-3 text-left text-sm';

/** One email in a conversation. */
export function Message({ message: m, folded, all, foldable, names, spam, onReply, onSpam }: {
  message: MessageRow;
  /** Whether it starts as one line. */
  folded: boolean;
  /** Set to open or fold every email at once. */
  all: { open: boolean } | null;
  foldable: boolean;
  /** What people in this conversation are called, by address. */
  names: Map<string, string>;
  onReply: (m: MessageRow, how: 'reply' | 'all' | 'forward') => void;
  /** Whether the conversation is in Spam. */
  spam: boolean;
  onSpam: () => void;
}) {
  const mail = useMail();
  const router = useRouter();
  const row = useRef<HTMLLIElement>(null);
  const [open, setOpen] = useState(!folded);
  const [followed, setFollowed] = useState(all);
  if (all !== followed) {
    setFollowed(all);
    if (all) setOpen(all.open);
  }
  const way = m.suspicious ? null : unsubscribeWay(m.unsubscribe, m.unsubscribeClick);
  const name = m.outgoing ? 'You' : m.fromName || m.fromAddr;
  // Pictures inside the email are already there to see.
  const files = m.attachments.filter((f) => !(f.saved && f.contentId && m.html?.includes(`cid:${f.contentId}`)));
  const face = m.outgoing ? <YourFace /> : <Face name={m.fromName} address={m.fromAddr} suspicious={m.suspicious} />;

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

  /** Only this email, without the others. */
  const printThis = () => {
    const [el, convo] = [row.current, row.current?.closest<HTMLElement>('[data-convo]')];
    if (!el || !convo) return;
    el.dataset.print = '';
    convo.dataset.printing = '';
    addEventListener('afterprint', () => { delete el.dataset.print; delete convo.dataset.printing; }, { once: true });
    // After the menu has gone, so it isn't printed.
    setTimeout(() => print(), 250);
  };

  if (!open) {
    return (
      <li ref={row} data-message className="border-b last:border-b-0">
        <button type="button" aria-expanded={false} onClick={() => setOpen(true)}
          className={`${HEAD} -mx-2 w-[calc(100%+1rem)] rounded-lg px-2 py-3 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset`}>
          {face}
          <span className="min-w-0">
            <span className="block truncate text-[15px] font-medium">{name}</span>
            <span className="block truncate text-muted-foreground print:whitespace-normal">{oneLine(splitQuoted(m.text).fresh).slice(0, 200)}</span>
          </span>
          <span className="flex items-center gap-1.5 self-start pt-1 text-xs whitespace-nowrap text-muted-foreground">
            {files.length > 0 && <Paperclip className="size-3.5" role="img" aria-label="Has attachments" />}
            <Time at={m.at} />
          </span>
        </button>
      </li>
    );
  }
  return (
    <li ref={row} data-message className="border-b py-4 last:border-b-0">
      <header className={foldable ? `${HEAD} cursor-pointer` : HEAD}
        // The name is a button too, for keyboards. Menus open outside of this but still report here.
        onClick={(e) => {
          const at = e.target as HTMLElement;
          if (foldable && e.currentTarget.contains(at) && !at.closest('button, a') && !getSelection()?.toString()) setOpen(false);
        }}>
        {face}
        <div className="min-w-0">
          <h3 className="flex min-w-0 items-baseline gap-2">
            {foldable
              ? <button type="button" aria-expanded onClick={() => setOpen(false)} className="truncate rounded-sm text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring">{name}</button>
              : <span className="truncate text-[15px] font-semibold">{name}</span>}
            {name !== m.fromAddr && <span className="hidden truncate text-xs font-normal text-muted-foreground @md:inline">{m.fromAddr}</span>}
          </h3>
          <div className="flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
            <Details message={m} names={names} />
            {way && <Button type="button" variant="link" size="xs" className="shrink-0 text-muted-foreground underline print:hidden" onClick={() => void unsubscribe()}><MailMinus />Unsubscribe</Button>}
          </div>
        </div>
        <div className="-mr-2 flex shrink-0 items-center self-start md:-mt-1">
          <span className="mr-1 text-xs whitespace-nowrap text-muted-foreground"><Time at={m.at} className="@lg:hidden print:hidden" /><Time at={m.at} full className="hidden @lg:inline print:inline" /></span>
          <Tool plain size="icon-sm" label={`Reply to ${name === 'You' ? 'this email' : name}`} className="hidden @md:inline-flex print:hidden" onClick={() => onReply(m, mail.prefs.replyAll ? 'all' : 'reply')}>{mail.prefs.replyAll ? <ReplyAll /> : <Reply />}</Tool>
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Tool plain size="icon-sm" label="More about this email" className="print:hidden"><EllipsisVertical /></Tool></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-w-80">
              <DropdownMenuItem onSelect={() => onReply(m, 'reply')}>Reply</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onReply(m, 'all')}>Reply all</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onReply(m, 'forward')}>Forward</DropdownMenuItem>
              <DropdownMenuSeparator />
              {!m.outgoing && (
                <>
                  <DropdownMenuItem onSelect={() => router.push(`/mail/settings/filters?filter=${encodeURIComponent(`from:${m.fromAddr}`)}`)}>Filter messages like this</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => void block()}><span className="truncate">Block {m.fromAddr}</span></DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem onSelect={printThis}>Print this email</DropdownMenuItem>
              <DropdownMenuItem asChild><a href={`/original/${m.id}`} target="_blank" rel="noopener">Show original</a></DropdownMenuItem>
              <DropdownMenuItem asChild><SaveLink href={`/original/${m.id}?download`} name={`${m.subject.slice(0, 80) || 'email'}.eml`} type="message/rfc822">Download email</SaveLink></DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <div className="pt-4">
        {m.suspicious && (
          <Alert variant="destructive" className="mb-4 border-destructive/40 bg-destructive/5">
            <ShieldAlert />
            <AlertTitle>Be careful with this email</AlertTitle>
            <AlertDescription>
              <p>It may not really be from {m.fromAddr}. Don&apos;t open links or send any details.</p>
              {!spam && <Button type="button" variant="outline" size="sm" className="mt-1.5 text-foreground print:hidden" onClick={onSpam}>Report spam</Button>}
            </AlertDescription>
          </Alert>
        )}
        {m.undelivered && <Alert variant="destructive" className="mb-4 border-destructive/40 bg-destructive/5"><ShieldAlert /><AlertDescription>This didn&apos;t reach {m.undelivered}.</AlertDescription></Alert>}
        <MessageBody text={m.text} html={m.html} files={m.attachments} suspicious={m.suspicious} spam={spam} />
        <Attachments files={files} subject={m.subject} />
      </div>
    </li>
  );
}

/** "to me, Leo", which opens to everything about who and when. */
function Details({ message: m, names }: { message: MessageRow; names: Map<string, string> }) {
  const { addresses } = useMail();
  const everyone = [...new Set([m.toAddrs, m.ccAddrs, m.bccAddrs].flatMap(list).map((a) => a.toLowerCase()))];
  const short = everyone.map((a) => {
    if (addresses.includes(a)) return addresses.length > 1 ? `me (${shortAddress(a, addresses)})` : 'me';
    return names.get(a)?.split(' ')[0] ?? a;
  });
  const said = short.length > 3 ? `${short.slice(0, 2).join(', ')} and ${short.length - 2} more` : short.join(', ');
  const people = (addrs: string) => list(addrs).map((a) => {
    const known = names.get(a.toLowerCase());
    return <span key={a} className="block">{known && <span className="font-medium">{known} </span>}<span className={known && 'text-muted-foreground'}>{a}</span></span>;
  });
  const rows: [string, React.ReactNode][] = [
    ['From', <><span key="n" className="font-medium">{m.fromName} </span><span key="a" className="text-muted-foreground">{m.fromAddr}</span></>],
    ...(m.replyTo && m.replyTo !== m.fromAddr ? [['Replies go to', m.replyTo] as [string, React.ReactNode]] : []),
    ['To', people(m.toAddrs)],
    ...(m.ccAddrs ? [['Copied to', people(m.ccAddrs)] as [string, React.ReactNode]] : []),
    ...(m.bccAddrs ? [['Blind copy to', people(m.bccAddrs)] as [string, React.ReactNode]] : []),
    ['Date', <Time key="t" at={m.at} full />],
    ['Subject', m.subject || '(no subject)'],
  ];
  return (
    <>
      <Popover>
        <PopoverTrigger className="flex min-w-0 items-center gap-0.5 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring max-md:py-1 print:hidden" title="Show details">
          <span className="truncate">to {said || 'hidden addresses'}</span><ChevronDown className="size-3.5 shrink-0" aria-label="Show details" />
        </PopoverTrigger>
        <PopoverContent align="start" collisionPadding={16} className="w-[min(26rem,calc(100vw-2rem))] text-sm">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2 wrap-anywhere">
            {rows.map(([what, value]) => <div key={what} className="contents"><dt className="text-muted-foreground">{what}</dt><dd>{value}</dd></div>)}
          </dl>
          <div className="mt-4"><CopyButton text={m.fromAddr}>Copy address</CopyButton></div>
        </PopoverContent>
      </Popover>
      <span className="hidden wrap-anywhere print:inline">{m.fromAddr} to {m.toAddrs}{m.ccAddrs && `, copied to ${m.ccAddrs}`}{m.bccAddrs && `, blind copy to ${m.bccAddrs}`}</span>
    </>
  );
}
