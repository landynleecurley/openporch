'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { Archive, Inbox, PenLine, Send, Settings, Star, Trash2 } from 'lucide-react';
import { shortAddress } from '@/lib/text';
import { Logo } from './Logo';

const FOLDERS = [
  ['inbox', 'Inbox', Inbox],
  ['starred', 'Starred', Star],
  ['sent', 'Sent', Send],
  ['archive', 'Archive', Archive],
  ['trash', 'Trash', Trash2],
] as const;

export function Sidebar({ addresses, unread, logo }: {
  addresses: string[]; unread: Record<string, number>; logo: string | null;
}) {
  const [, folder, thread] = usePathname().split('/');
  const address = useSearchParams().get('a') ?? '';
  const total = Object.values(unread).reduce((a, b) => a + b, 0);

  return (
    <aside className={thread || folder === 'compose' || folder === 'settings' ? 'side side-reading' : 'side'}>
      <Link href="/inbox" className="home"><Logo own={logo} size={27} /></Link>
      <Link href="/compose" className="btn btn-main compose-link">
        <PenLine size={16} aria-hidden />
        <span>Write</span>
      </Link>
      <nav aria-label="Folders" className="folders">
        {FOLDERS.map(([slug, name, Icon]) => (
          <Link key={slug} href={`/${slug}`} prefetch={false} aria-current={folder === slug ? 'page' : undefined}>
            <Icon size={17} aria-hidden />
            <span>{name}</span>
            {slug === 'inbox' && total > 0 && (
              <b aria-label={`${total} unread`}>{total}</b>
            )}
          </Link>
        ))}
      </nav>
      {addresses.length > 1 && (
        <nav aria-label="Addresses" className="addresses">
          <h2>Addresses</h2>
          {['', ...addresses].map((a) => (
            <Link
              key={a}
              href={a ? `/inbox?a=${encodeURIComponent(a)}` : '/inbox'}
              prefetch={false}
              aria-current={folder === 'inbox' && address === a ? 'true' : undefined}
              title={a || undefined}
            >
              <span>{a ? shortAddress(a, addresses) : 'All mail'}</span>
              {a && unread[a] > 0 && <b aria-label={`${unread[a]} unread`}>{unread[a]}</b>}
            </Link>
          ))}
        </nav>
      )}
      <nav aria-label="App" className="app-links">
        <Link href="/settings" prefetch={false} aria-current={folder === 'settings' ? 'page' : undefined}>
          <Settings size={17} aria-hidden />
          <span>Settings</span>
        </Link>
      </nav>
    </aside>
  );
}
