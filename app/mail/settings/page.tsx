import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { OWNED, Section } from '@/components/Section';
import { SettingsForm } from '@/components/SettingsForm';
import { Time } from '@/components/Time';
import { Button } from '@/components/ui/button';
import { requireUser } from '@/lib/auth';
import { DEMO } from '@/lib/config';
import { lookUpDomain } from '@/lib/domain';
import { lastReceived } from '@/lib/mailbox';
import { getSettings } from '@/lib/settings';
import { domainOf } from '@/lib/text';

export const metadata: Metadata = { title: 'Settings' };

async function DomainStatus({ domain }: { domain: string }) {
  const { incoming } = await lookUpDomain(domain);
  return (
    <>
      <span className="flex-1 text-muted-foreground">
        {incoming.to === 'cloudflare' && 'Incoming mail goes to Cloudflare.'}
        {incoming.to === 'elsewhere' && `Incoming mail goes to ${incoming.host}, not Cloudflare.`}
        {incoming.to === 'nobody' && 'Nothing receives mail for this domain yet.'}
        {incoming.to === 'unknown' && "Couldn't look this domain up just now."}
      </span>
      {!DEMO && incoming.to !== 'cloudflare' && (
        <Button asChild variant="outline" size="sm"><Link href={`/setup?domain=${encodeURIComponent(domain)}`} prefetch={false}>Connect it</Link></Button>
      )}
    </>
  );
}

export default async function SettingsPage() {
  await requireUser();
  const [settings, last] = await Promise.all([getSettings(), lastReceived()]);
  const { name, addresses, accountId, logo, token, tokenLost, lastTick } = settings;
  const domains = [...new Set(addresses.map(domainOf))];

  return (
    <>
      <SettingsForm
        name={name}
        addresses={addresses}
        accountId={accountId}
        logo={logo}
        hasToken={!!token}
        tokenLost={tokenLost}
        tokenField={DEMO ? 'demo' : process.env.SETTINGS_KEY ? 'open' : 'no-key'}
      />

      <Section title="Receiving" about={last ? <>The last email arrived <Time at={last} long />.</> : 'No email has arrived yet.'}>
        {domains.length > 0 && (
          <ul className={OWNED}>
            {domains.map((d) => (
              <li key={d} className="flex-wrap">
                <span className="font-medium">{d}</span>
                <Suspense fallback={<span className="text-muted-foreground">Checking…</span>}>
                  <DomainStatus domain={d} />
                </Suspense>
              </li>
            ))}
          </ul>
        )}
        {DEMO ? <p className="text-sm text-muted-foreground">In your own copy, a guide takes you through connecting your domain.</p> : (
          <>
            <p className="text-sm text-muted-foreground">
              {lastTick ? <>Cloudflare&apos;s timer last ran <Time at={lastTick} long />. It sends scheduled emails while the app is closed.</> : "Cloudflare's timer hasn't run yet, so scheduled emails only leave while the app is open."}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline"><Link href="/setup" prefetch={false}>Open the setup guide</Link></Button>
              <Button asChild variant="ghost"><Link href="/setup/worker" prefetch={false}>Worker code and key</Link></Button>
            </div>
          </>
        )}
      </Section>
    </>
  );
}
