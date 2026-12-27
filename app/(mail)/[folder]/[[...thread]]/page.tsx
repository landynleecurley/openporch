import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Search, Settings } from 'lucide-react';
import { Conversation } from '@/components/Conversation';
import { Logo } from '@/components/Logo';
import { ThreadList } from '@/components/ThreadList';
import { isSignedIn, requireUser } from '@/lib/auth';
import { getThread, listThreads } from '@/lib/mailbox';
import { getSettings } from '@/lib/settings';
import { shortAddress } from '@/lib/text';
import { FOLDERS, type Folder } from '@/lib/types';

type Props = {
  params: Promise<{ folder: string; thread?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const TITLES: Record<Folder, string> = {
  inbox: 'Inbox', starred: 'Starred', sent: 'Sent', archive: 'Archive', trash: 'Trash',
};
const EMPTY: Record<Folder, string> = {
  inbox: 'Nothing waiting for you.',
  starred: 'Star a conversation to keep it here.',
  sent: 'Emails you send appear here.',
  archive: 'Archived conversations appear here.',
  trash: 'The trash is empty.',
};

const isFolder = (f: string): f is Folder => (FOLDERS as readonly string[]).includes(f);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { folder, thread } = await params;
  if (!isFolder(folder)) return { title: 'Not found' };
  // The title is worked out apart from the page, so it has to check too.
  const open = thread && (await isSignedIn()) ? await getThread(thread[0]) : null;
  return { title: open?.thread.subject || TITLES[folder] };
}

export default async function FolderPage({ params, searchParams }: Props) {
  await requireUser();
  const [{ folder, thread }, sp] = await Promise.all([params, searchParams]);
  if (!isFolder(folder) || (thread && thread.length > 1)) notFound();

  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');
  const search = one(sp.q).trim().slice(0, 200);
  const { addresses, logo } = await getSettings();
  const address = addresses.includes(one(sp.a)) ? one(sp.a) : '';
  const page = Math.min(Math.max(Number.parseInt(one(sp.p), 10) || 0, 0), 10_000);

  const [{ threads, more }, open] = await Promise.all([
    listThreads(folder, { address, search, page }),
    thread ? getThread(thread[0]) : null,
  ]);
  if (thread && !open) notFound();

  const link = (p: number) => {
    const qs = new URLSearchParams({ ...(search && { q: search }), ...(address && { a: address }), ...(p > 0 && { p: String(p) }) });
    return qs.size > 0 ? `?${qs}` : '';
  };

  return (
    <main className={open ? 'panes reading' : 'panes'}>
      <section className="list" aria-label={TITLES[folder]}>
        <header>
          <div className="title">
            <span className="phone"><Logo own={logo} size={28} name={false} /></span>
            <h1>{address ? shortAddress(address, addresses) : TITLES[folder]}</h1>
            <Link href="/settings" className="phone icon" aria-label="Settings"><Settings size={20} aria-hidden /></Link>
          </div>
          <form role="search" action={`/${folder}`} className="search">
            <Search size={16} aria-hidden />
            <input type="search" name="q" defaultValue={search} key={search} placeholder="Search mail" aria-label="Search mail" />
            {address && <input type="hidden" name="a" value={address} />}
          </form>
          {folder === 'inbox' && addresses.length > 1 && (
            <nav aria-label="Addresses" className="phone chips">
              {['', ...addresses].map((a) => (
                <Link key={a} href={a ? `/inbox?a=${encodeURIComponent(a)}` : '/inbox'} prefetch={false} aria-current={address === a ? 'true' : undefined}>
                  {a ? shortAddress(a, addresses) : 'All mail'}
                </Link>
              ))}
            </nav>
          )}
        </header>
        {threads.length > 0 ? (
          <ThreadList threads={threads} folder={folder} query={link(page)} openId={open?.thread.id} addresses={address ? [] : addresses} />
        ) : (
          <p className="empty">
            {search ? `No mail matches "${search}".` : addresses.length > 0 ? EMPTY[folder] : (
              <><Link href="/settings">Add your domain in Settings</Link> to start sending and receiving mail.</>
            )}
          </p>
        )}
        {(page > 0 || more) && (
          <nav className="pages" aria-label="Pages">
            {page > 0 ? <Link href={`/${folder}${link(page - 1)}`}>Newer</Link> : <span />}
            {more && <Link href={`/${folder}${link(page + 1)}`}>Older</Link>}
          </nav>
        )}
      </section>
      {open ? (
        <Conversation key={open.thread.id} {...open} addresses={addresses} back={`/${folder}${link(page)}`} />
      ) : (
        <p className="pick">Choose a conversation to read it.</p>
      )}
    </main>
  );
}
