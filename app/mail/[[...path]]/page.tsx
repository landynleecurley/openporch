import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Inbox, Mail as MailIcon } from 'lucide-react';
import { Conversation } from '@/components/Conversation';
import { DraftList } from '@/components/DraftList';
import { LinkTabs } from '@/components/LinkTabs';
import { SearchBox } from '@/components/SearchBox';
import { ThreadList } from '@/components/ThreadList';
import { WriteButton } from '@/components/WriteButton';
import { Button } from '@/components/ui/button';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia } from '@/components/ui/empty';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { isSignedIn, requireUser } from '@/lib/auth';
import { listDrafts } from '@/lib/drafts';
import { type ListQuery, getCounts, getThread, listThreads } from '@/lib/mailbox';
import { type Place, placeLink, readPlace, toCode } from '@/lib/links';
import { getLabels } from '@/lib/rules';
import { getSettings } from '@/lib/settings';
import { shortAddress } from '@/lib/text';
import { type View, total } from '@/lib/types';
import { cn } from '@/lib/utils';

type Props = {
  /** Described in lib/links.ts. */
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const TITLES: Record<View, string> = {
  inbox: 'Inbox', starred: 'Starred', snoozed: 'Snoozed', sent: 'Sent', drafts: 'Drafts', scheduled: 'Scheduled',
  archive: 'Archive', all: 'All mail', spam: 'Spam', trash: 'Trash',
};
const EMPTY: Record<View | 'label', string> = {
  inbox: 'Nothing waiting for you.',
  starred: 'Star a conversation to keep it here.',
  snoozed: 'Snoozed conversations wait here until their time comes.',
  sent: 'Emails you send appear here.',
  drafts: 'Emails you start and don\'t send are kept here.',
  scheduled: 'Emails you schedule wait here until they go out.',
  archive: 'Archived conversations appear here.',
  all: 'All your mail appears here, apart from spam and trash.',
  spam: 'No spam.',
  trash: 'The trash is empty.',
  label: 'No conversations have this label yet.',
};

async function where({ params }: Props) {
  const place = readPlace((await params).path ?? []);
  if (!place) return null;
  const { folder, name = '' } = place;
  const label = folder === 'label' ? (await getLabels()).find((l) => l.name.toLowerCase() === name.toLowerCase()) : undefined;
  if (folder === 'label' && !label) return null;
  // A search looks through all mail. `in:spam` and others narrow it.
  const view: View | 'label' = folder === 'search' ? 'all' : folder;
  return { place, view, label, search: folder === 'search' ? name.slice(0, 500) : '', title: label?.name ?? (folder === 'search' ? 'Search' : TITLES[view as View]) };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  // The title is worked out apart from the page, so it has to check too.
  if (!(await isSignedIn())) return {};
  const at = await where(props);
  if (!at) return { title: 'Not found' };
  const open = at.place.thread ? await getThread(at.place.thread) : null;
  if (open) return { title: open.thread.subject || '(no subject)' };
  const { addresses } = await getSettings();
  const address = addresses[at.place.user ?? -1];
  const unread = at.view === 'inbox' ? total(await getCounts(), 'inbox', address) : 0;
  return { title: `${at.title}${unread > 0 ? ` (${unread})` : ''}${address ? ` · ${shortAddress(address, addresses)}` : ''}` };
}

export default async function ListPage(props: Props) {
  await requireUser();
  if (!(await props.params).path) redirect(placeLink({ folder: 'inbox' }));
  const [at, sp, { addresses, prefs, lastTick }, jar] = await Promise.all([where(props), props.searchParams, getSettings(), cookies()]);
  // Nothing can arrive or leave without an address.
  if (addresses.length === 0) redirect('/setup');
  if (!at) notFound();
  const { place, view, label, search, title } = at;
  const base = placeLink({ ...place, thread: undefined });

  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');
  const address = addresses[place.user ?? -1] ?? '';
  const goTo = (to: Partial<Place>) => redirect(placeLink({ ...place, ...to }));
  if (place.user !== undefined && !address && !place.thread) goTo({ user: undefined });
  const page = Math.min(Math.max(Number.parseInt(one(sp.p), 10) || 0, 0), 10_000);
  const tabs = view === 'inbox' && prefs.tabs && !search;
  const tab = tabs ? (one(sp.tab) === 'lists' ? 'lists' : 'main') : undefined;
  const link = (more: { p?: number; tab?: string } = {}) => {
    const p = more.p ?? page;
    const t = more.tab ?? tab;
    const qs = new URLSearchParams({ ...(t === 'lists' && { tab: t }), ...(p > 0 && { p: String(p) }) });
    return qs.size > 0 ? `?${qs}` : '';
  };

  const header = (
    <header className="sticky top-0 z-10 grid shrink-0 gap-2.5 border-b bg-background p-3">
      <div className="flex min-w-0 items-center gap-1.5">
        <SidebarTrigger className="size-8 text-muted-foreground max-md:size-10" />
        <h1 className="truncate text-xl font-semibold tracking-tight">{title}</h1>
        {address && <span className="ml-auto truncate pl-2 text-sm text-muted-foreground" title={address}>{shortAddress(address, addresses)}</span>}
      </div>
      <SearchBox search={search} />
    </header>
  );
  const nothing = search ? `No mail matches "${search}".` : addresses.length > 0 ? EMPTY[view] : (
    <><Link href="/mail/settings/profile">Add your address in Settings</Link> to start sending and receiving mail.</>
  );
  const PANES = 'grid min-h-0 flex-1 md:grid-cols-[minmax(17.5rem,23.5rem)_minmax(0,1fr)] print:block';
  const LIST = 'flex min-h-0 min-w-0 flex-col overflow-y-auto pb-20 md:border-r lg:pb-0 print:hidden';

  if (view === 'drafts' || view === 'scheduled') {
    if (place.thread) notFound();
    const drafts = await listDrafts(view, address);
    return (
      <div className={PANES}>
        <section data-list className={LIST} aria-label={title}>
          {header}
          {view === 'scheduled' && drafts.length > 0 && lastTick === null && (
            <p className="border-b px-4 py-2.5 text-sm text-muted-foreground">Until you add the Worker&apos;s timer in <Link href="/mail/settings/domain" className="underline underline-offset-3">Settings</Link>, these only go out while the app is open somewhere.</p>
          )}
          {drafts.length > 0 ? <DraftList drafts={drafts} scheduled={view === 'scheduled'} /> : <Nothing>{nothing}</Nothing>}
        </section>
        <Nothing pane>{view === 'drafts' ? 'Choose a draft to continue it.' : 'Choose an email to change it or stop it.'}</Nothing>
        <WriteButton />
      </div>
    );
  }

  const list: ListQuery = {
    view, label: label?.id, tab,
    ...(address && { address }), ...(search && { search }), timeZone: zoneOf(jar.get('tz')?.value),
  };
  const [{ threads, more }, open, counts] = await Promise.all([
    listThreads(list, page),
    place.thread ? getThread(place.thread) : null,
    getCounts(),
  ]);
  if (place.thread && !open) notFound();
  // Numbers change when addresses are reordered or removed. The conversation is still the same one.
  if (open && place.user !== undefined && open.thread.address !== address) {
    const user = addresses.indexOf(open.thread.address);
    goTo({ user: user < 0 ? undefined : user });
  }

  const spot = threads.findIndex((t) => t.id === open?.thread.id);
  const beside = (by: number) => (spot >= 0 && threads[spot + by] ? `${base}/${toCode(threads[spot + by].id)}${link()}` : undefined);

  return (
    <div className={PANES}>
      <section data-list className={cn(LIST, open && 'max-md:hidden')} aria-label={title}>
        {header}
        {tabs && (
          <LinkTabs label="Inbox tabs" className="shrink-0 px-2" current={base + link({ p: 0, tab })}
            tabs={[{ href: base + link({ p: 0, tab: 'main' }), name: 'Primary' }, { href: base + link({ p: 0, tab: 'lists' }), name: 'Newsletters', count: total(counts, 'lists', address) }]} />
        )}
        {threads.length > 0 ? (
          <ThreadList key={`${base}${link()}`} threads={threads} list={list} more={more || page > 0} query={link()} openId={open?.thread.id} addresses={address ? [] : addresses} />
        ) : (
          <Nothing>{tab === 'lists' ? 'No newsletters.' : nothing}</Nothing>
        )}
        {(page > 0 || more) && (
          <nav className="flex justify-between p-3" aria-label="Pages">
            {page > 0 ? <Button asChild variant="outline" size="sm"><Link href={`${base}${link({ p: page - 1 })}`}>Newer</Link></Button> : <span />}
            {more && <Button asChild variant="outline" size="sm"><Link href={`${base}${link({ p: page + 1 })}`}>Older</Link></Button>}
          </nav>
        )}
      </section>
      {open ? <Conversation key={open.thread.id} {...open} back={`${base}${link()}`} newer={beside(-1)} older={beside(1)} /> : <Nothing pane>Choose a conversation to read it.</Nothing>}
      {!open && <WriteButton />}
    </div>
  );
}

/** Instead of a list, or instead of an open conversation next to it. */
function Nothing({ pane = false, children }: { pane?: boolean; children: React.ReactNode }) {
  return (
    <Empty className={pane ? 'max-md:hidden print:hidden' : 'flex-none py-12'}>
      <EmptyHeader>
        <EmptyMedia variant="icon">{pane ? <MailIcon /> : <Inbox />}</EmptyMedia>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </Empty>
  );
}

/** The reader's own time zone, if their browser sent one that exists. */
function zoneOf(cookie: string | undefined): string {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: decodeURIComponent(cookie ?? 'UTC') }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}
