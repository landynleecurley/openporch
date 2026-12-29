import { cookies } from 'next/headers';
import { after } from 'next/server';
import { AutoRefresh } from '@/components/AutoRefresh';
import { ClockProvider } from '@/components/Clock';
import { InstallApp } from '@/components/InstallApp';
import { MailProvider } from '@/components/Mail';
import { MailSidebar } from '@/components/MailSidebar';
import { Shortcuts } from '@/components/Shortcuts';
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar';
import { requireUser } from '@/lib/auth';
import { tick } from '@/lib/automatic';
import { getClock } from '@/lib/clock';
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
  const [counts, newest, labels, templates, { name, photo, addresses, logo, prefs }, received, clock, jar] = await Promise.all([
    getCounts(), newestUnread(), getLabels(), getTemplates(), getSettings(), DEMO || hasReceived(), getClock(), cookies(),
  ]);
  // In case Cloudflare's timer isn't set up. The demo has nothing to send.
  if (!DEMO) after(() => tick().catch((err) => console.error('Tick failed', err)));
  return (
    <SidebarProvider defaultOpen={jar.get('sidebar_state')?.value !== 'false'} data-theme={prefs.theme} data-density={prefs.density}
      className="group/shell h-dvh min-h-0 print:block print:h-auto">
      <AutoRefresh newest={newest} live={!DEMO} />
      <ClockProvider first={clock}>
        <MailProvider name={name} photo={photo} addresses={addresses} labels={labels} templates={templates} prefs={prefs}>
          <MailSidebar addresses={addresses} counts={counts} logo={logo} unfinished={!received} demo={DEMO} startWithMore={jar.get('sidebar_more')?.value === 'true'} />
          <SidebarInset className="min-h-0 min-w-0">{children}</SidebarInset>
          <Shortcuts />
          {!DEMO && <InstallApp />}
        </MailProvider>
      </ClockProvider>
    </SidebarProvider>
  );
}
