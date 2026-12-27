import type { Metadata } from 'next';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Suspense } from 'react';
import { headers } from 'next/headers';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { CopyButton } from '@/components/CopyButton';
import { InboundKey } from '@/components/InboundKey';
import { SettingsForm } from '@/components/SettingsForm';
import { SignOut } from '@/components/SignOut';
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
    <span>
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
  const { name, addresses, accountId, logo, token, tokenLost } = settings;
  const domains = [...new Set(addresses.map((a) => a.split('@')[1]))];
  const url = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}/api/inbound`;

  return (
    <main className="writing settings">
      <div className="bar">
        <Link href="/inbox" className="icon back" aria-label="Back to the inbox">
          <ArrowLeft size={18} aria-hidden />
        </Link>
      </div>
      <h1>Settings</h1>
      <SettingsForm
        name={name}
        addresses={addresses}
        accountId={accountId}
        logo={logo}
        hasToken={!!token}
        tokenLost={tokenLost}
        tokenField={DEMO ? 'demo' : process.env.SETTINGS_KEY ? 'open' : 'no-key'}
      />

      <section>
        <h2>Receiving</h2>
        {domains.length > 0 && (
          <ul className="domains">
            {domains.map((d) => (
              <li key={d}>
                <strong>{d}</strong>
                <Suspense fallback={<span>Checking…</span>}>
                  <DomainStatus domain={d} />
                </Suspense>
              </li>
            ))}
          </ul>
        )}
        <p>{last ? <>The last email arrived <Time at={last} long />.</> : 'No email has arrived yet.'}</p>
        <h3>Connect your domain</h3>
        <ol className="steps">
          <li>
            <p>In Cloudflare, create a Worker and replace its code with this.</p>
            <CopyButton text={worker}>Copy the Worker code</CopyButton>
          </li>
          <li>
            <p>Add these to the Worker as variables. Make the key a secret.</p>
            <dl className="vars">
              <div>
                <dt>INBOUND_URL</dt>
                <dd><code>{url}</code><CopyButton text={url}>Copy</CopyButton></dd>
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
            <p>
              In Email Routing, send the domain&apos;s mail to that Worker. This moves all of its incoming mail away
              from your current provider, so do it last.
            </p>
          </li>
        </ol>
      </section>
      {!DEMO && <SignOut className="phone" />}
    </main>
  );
}
