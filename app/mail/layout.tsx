import { cookies } from 'next/headers';
import { after } from 'next/server';
import { AutoRefresh } from '@/components/AutoRefresh';
import { InstallApp } from '@/components/InstallApp';
import { MailProvider } from '@/components/Mail';
import { MailSidebar } from '@/components/MailSidebar';
import { Shortcuts } from '@/components/Shortcuts';
import { SignOut } from '@/components/SignOut';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { requireUser } from '@/lib/auth';
import { tick } from '@/lib/automatic';
import { SOURCE_URL } from '@/lib/brand';
import { DEMO, installable } from '@/lib/config';
import { getCounts, newestUnread } from '@/lib/mailbox';
import { getLabels, getTemplates } from '@/lib/rules';
import { getSettings } from '@/lib/settings';
import { hasReceived } from '@/lib/setup';

// Sending waits until an email can no longer be taken back, up to 30 seconds.
export const maxDuration = 60;

export const metadata = installable;

export default async function MailLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const [counts, newest, labels, templates, { addresses, logo, prefs }, received, jar] = await Promise.all([
    getCounts(), newestUnread(), getLabels(), getTemplates(), getSettings(), DEMO || hasReceived(), cookies(),
  ]);
  // In case Cloudflare's timer isn't set up. The demo has nothing to send.
  if (!DEMO) after(() => tick().catch((err) => console.error('Tick failed', err)));
  return (
    <SidebarProvider defaultOpen={jar.get('sidebar_state')?.value !== 'false'} data-theme={prefs.theme} data-density={prefs.density}
      className="group/shell h-dvh min-h-0 print:block print:h-auto">
      <AutoRefresh newest={newest} live={!DEMO} />
      <MailProvider addresses={addresses} labels={labels} templates={templates} prefs={prefs}>
        <MailSidebar addresses={addresses} counts={counts} logo={logo} unfinished={!received}>
          {DEMO ? (
            <p className="px-2 py-1 text-xs/relaxed text-muted-foreground group-data-[collapsible=icon]:hidden">
              This is a demo with made-up mail. Nothing is sent. <a href={SOURCE_URL} target="_blank" rel="noopener" className="underline underline-offset-2">Get OpenPorch</a>
            </p>
          ) : <SignOut />}
        </MailSidebar>
        <SidebarInset className="min-h-0 min-w-0">{children}</SidebarInset>
        <Shortcuts />
        {!DEMO && <InstallApp />}
      </MailProvider>
    </SidebarProvider>
  );
}
