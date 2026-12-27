import type { Metadata } from 'next';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import { CopyButton } from '@/components/CopyButton';
import { InboundKey } from '@/components/InboundKey';
import { OWNED, Section } from '@/components/Section';
import { SettingsForm } from '@/components/SettingsForm';
import { Time } from '@/components/Time';
import { requireUser } from '@/lib/auth';
import { DEMO } from '@/lib/config';
import { lookUpIncoming } from '@/lib/domain';
import { lastReceived } from '@/lib/mailbox';
import { getSettings, inboundHash } from '@/lib/settings';

export const metadata: Metadata = { title: 'Settings' };

async function DomainStatus({ domain }: { domain: string }) {
  const mail = await lookUpIncoming(domain);
  return (
    <span className="text-muted-foreground">
      {mail.to === 'cloudflare' && 'Incoming mail goes to Cloudflare.'}
      {mail.to === 'elsewhere' && `Incoming mail goes to ${mail.host}, not Cloudflare.`}
      {mail.to === 'nobody' && 'Nothing receives mail for this domain yet.'}
      {mail.to === 'unknown' && "Couldn't look this domain up just now."}
    </span>
  );
}

export default async function SettingsPage() {
  await requireUser();
  const [settings, last, h, worker] = await Promise.all([
    getSettings(),
    lastReceived(),
    headers(),
    readFile(join(process.cwd(), 'workers/inbound.js'), 'utf8'),
  ]);
  const { name, addresses, accountId, logo, token, tokenLost, lastTick } = settings;
  const domains = [...new Set(addresses.map((a) => a.split('@')[1]))];
  const url = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}/api/inbound`;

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
        <h3 className="-mb-2 text-sm font-medium">Connect your domain</h3>
        <ol className="grid list-decimal gap-5 pl-5 text-sm/relaxed marker:text-muted-foreground [&_code]:font-mono [&_code]:text-[13px] [&_code]:wrap-anywhere">
          <li>
            <p className="mb-2.5">In Cloudflare, create a Worker and replace its code with this.</p>
            <CopyButton text={worker}>Copy the Worker code</CopyButton>
          </li>
          <li>
            <p className="mb-2.5">Add these to the Worker as variables. Make the key a secret.</p>
            <dl className="divide-y rounded-md border [&_dd]:flex [&_dd]:flex-wrap [&_dd]:items-center [&_dd]:gap-x-3 [&_dd]:gap-y-2 [&_dd]:text-muted-foreground [&_dt]:mb-1 [&_dt]:font-mono [&_dt]:text-[13px] [&_dt]:font-medium [&>div]:px-3 [&>div]:py-2.5">
              <div>
                <dt>INBOUND_URL</dt>
                <dd><code className="text-foreground">{url}</code><CopyButton text={url}>Copy</CopyButton></dd>
              </div>
              <div>
                <dt>INBOUND_EMAIL_SECRET</dt>
                <dd><InboundKey exists={inboundHash(settings) !== null} /></dd>
              </div>
              <div>
                <dt>BACKUP_TO</dt>
                <dd>A mailbox somewhere else that gets a copy of everything. Cloudflare asks you to confirm it first.</dd>
              </div>
            </dl>
          </li>
          <li>
            On the Worker&apos;s Triggers page, add a Cron Trigger of <code>*/30 * * * *</code>. It sends scheduled emails on
            time and empties old trash while the app is closed.{' '}
            {lastTick ? <>It last ran <Time at={lastTick} long />.</> : "It hasn't run yet."}
          </li>
          <li>
            In Email Routing, send the domain&apos;s mail to that Worker. This moves all of its incoming mail away
            from your current provider, so do it last.
          </li>
        </ol>
      </Section>
    </>
  );
}
