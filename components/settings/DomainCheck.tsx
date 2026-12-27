import Link from 'next/link';
import { CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DEMO } from '@/lib/config';
import { type Domain, lookUpDomain } from '@/lib/domain';
import type { Step } from '@/lib/setup';

type Check = { is: 'good' | 'bad' | 'unknown'; name: string; about: string; fix?: Step };

/** What has to be right for mail to get in, get out and be believed. */
function checks(d: Domain): Check[] {
  const { dns, incoming } = d;
  if (dns === 'unknown' && incoming.to === 'unknown') return [{ is: 'unknown', name: "Couldn't look this domain up just now", about: 'That says nothing about your mail. Try again in a minute.' }];
  if (dns === 'nobody') return [{ is: 'bad', name: "This domain doesn't exist", about: 'Check how it is spelled, and that it is still registered.', fix: 'addresses' }];
  return [
    ...(Array.isArray(dns) ? [{ is: 'bad', name: "Its DNS isn't on Cloudflare", about: `It's at ${dns[0]}. Cloudflare only carries mail for domains whose DNS it runs.`, fix: 'addresses' } as const] : []),
    incoming.to === 'cloudflare' ? { is: 'good', name: 'Receiving', about: 'Mail for this domain goes to Cloudflare, which hands it to you here.' }
      : incoming.to === 'unknown' ? { is: 'unknown', name: 'Receiving', about: "Couldn't check where its mail goes just now." }
        : { is: 'bad', name: 'Receiving', about: incoming.to === 'elsewhere' ? `Mail for this domain goes to ${incoming.host}, so it doesn't arrive here.` : 'Nothing receives mail for this domain yet.', fix: 'worker' },
    d.sending ? { is: 'good', name: 'Sending', about: 'Email Sending is turned on for this domain.' }
      : { is: 'bad', name: 'Sending', about: 'Email Sending is not turned on for this domain in Cloudflare.', fix: 'sending' },
    ...(d.spf ? [{ is: 'bad', name: 'Sender list (SPF)', about: "It doesn't name Cloudflare, so some mail can end up in spam.", fix: 'move' } as const] : []),
    d.signed ? { is: 'good', name: 'Signature (DKIM)', about: 'What you send is signed, so others can tell that it really came from you.' }
      : { is: 'bad', name: 'Signature (DKIM)', about: "What you send isn't signed. Turning on Email Sending adds this.", fix: 'sending' },
    d.dmarc === 'reject' || d.dmarc === 'quarantine'
      ? { is: 'good', name: 'Protection from fakes (DMARC)', about: d.dmarc === 'reject' ? 'Mail that only pretends to come from you is refused.' : 'Mail that only pretends to come from you goes to spam.' }
      : { is: 'bad', name: 'Protection from fakes (DMARC)', about: d.dmarc ? 'Your record asks others to do nothing about mail that pretends to come from you. Set it to p=quarantine or p=reject.' : 'Nothing tells others what to do with mail that pretends to come from you. Add a DMARC record in Cloudflare.' },
  ];
}

/** The demo's domain is made up, so there's nothing to look up. */
const CONNECTED: Domain = { zone: '', dns: 'cloudflare', incoming: { to: 'cloudflare' }, mx: [], sending: true, spf: null, signed: true, dmarc: 'reject', strict: false };

const ICONS = { good: CircleCheck, bad: TriangleAlert, unknown: CircleDashed };
const COLORS = { good: 'text-primary', bad: 'text-[light-dark(#94480a,#f0b482)]', unknown: 'text-muted-foreground' };
const SAID = { good: 'Fine', bad: 'Needs attention', unknown: 'Not known' };

export async function DomainCheck({ domain }: { domain: string }) {
  const all = checks(DEMO ? CONNECTED : await lookUpDomain(domain));
  const bad = all.filter((c) => c.is === 'bad').length;
  return (
    <>
      <ul className="grid gap-4">
        {all.map(({ is, name, about, fix }) => {
          const Icon = ICONS[is];
          return (
            <li key={name} className="flex items-start gap-3 text-sm">
              <Icon role="img" aria-label={SAID[is]} className={`mt-px size-4.5 shrink-0 ${COLORS[is]}`} />
              <span className="min-w-0 flex-1"><span className="block font-medium">{name}</span><span className="block text-muted-foreground wrap-anywhere">{about}</span></span>
              {fix && !DEMO && <Button asChild variant="outline" size="sm" className="max-md:h-10"><Link href={`/setup/${fix}?domain=${encodeURIComponent(domain)}`} prefetch={false} aria-label={`Fix: ${name}`}>Fix</Link></Button>}
            </li>
          );
        })}
      </ul>
      {DEMO ? <p className="text-sm text-muted-foreground">This is how it looks once a domain is connected.</p>
        : bad === 0 && all[0].is === 'good' && <p className="text-sm text-muted-foreground">Checked just now. Everything is as it should be.</p>}
    </>
  );
}
