import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { Section } from '@/components/Section';
import { Time } from '@/components/Time';
import { DomainCheck } from '@/components/settings/DomainCheck';
import { SettingsPage } from '@/components/settings/Page';
import { Sending } from '@/components/settings/Sending';
import { Button } from '@/components/ui/button';
import { requireUser } from '@/lib/auth';
import { DEMO } from '@/lib/config';
import { lastReceived } from '@/lib/mailbox';
import { getSettings } from '@/lib/settings';
import { domainOf } from '@/lib/text';

export const metadata: Metadata = { title: 'Domains and sending' };

export default async function DomainPage() {
  await requireUser();
  const [{ addresses, accountId, token, tokenLost, lastTick }, last] = await Promise.all([getSettings(), lastReceived()]);
  const domains = [...new Set(addresses.map(domainOf))];
  return (
    <SettingsPage slug="domain">
      <div id="domains" className="flex scroll-mt-20 flex-col gap-4">
        {domains.map((d) => (
          <Section key={d} title={d}>
            <Suspense fallback={<p className="text-sm text-muted-foreground">Checking…</p>}><DomainCheck domain={d} /></Suspense>
          </Section>
        ))}
        {domains.length === 0 && <Section title="No domain yet"><p className="text-sm text-muted-foreground">Add an address first, and its domain is checked here.</p></Section>}
      </div>
      <Sending accountId={accountId} hasToken={!!token} tokenLost={tokenLost} tokenField={DEMO ? 'demo' : process.env.SETTINGS_KEY ? 'open' : 'no-key'} />
      <Section id="receiving" title="Receiving" about="A Worker in your Cloudflare account hands each email to this copy.">
        <ul className="grid gap-1.5 text-sm">
          <li>{last ? <>The last email arrived <Time at={last} long />.</> : 'No email has arrived yet.'}</li>
          {!DEMO && (
            <li>{lastTick ? <>Its timer last ran <Time at={lastTick} long />. That sends scheduled emails while the app is closed.</> : "Its timer hasn't run yet, so scheduled emails only leave while the app is open."}</li>
          )}
        </ul>
        {DEMO ? <p className="text-sm text-muted-foreground">In your own copy, a guide takes you through connecting your domain.</p> : (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline"><Link href="/setup" prefetch={false}>Open the setup guide</Link></Button>
            <Button asChild variant="ghost"><Link href="/setup/worker" prefetch={false}>Worker code and key</Link></Button>
          </div>
        )}
      </Section>
    </SettingsPage>
  );
}
