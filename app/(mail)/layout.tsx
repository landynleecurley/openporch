import { Suspense } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { AutoRefresh } from '@/components/AutoRefresh';
import { SignOut } from '@/components/SignOut';
import { requireUser } from '@/lib/auth';
import { DEMO } from '@/lib/config';
import { unreadCounts } from '@/lib/mailbox';
import { getSettings } from '@/lib/settings';

export default async function MailLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const [unread, { addresses, logo }] = await Promise.all([unreadCounts(), getSettings()]);
  return (
    <div className="shell">
      <AutoRefresh />
      <Suspense>
        <Sidebar addresses={addresses} unread={unread} logo={logo} />
      </Suspense>
      {children}
      {DEMO ? (
        <p className="corner">Demo with made-up mail. Nothing is sent.</p>
      ) : (
        <SignOut className="corner" />
      )}
    </div>
  );
}
