import 'server-only';
import { headers } from 'next/headers';
import { cache } from 'react';
import { query } from './db';
import { type Domain, lookUpDomain } from './domain';
import { type Settings, getSettings, inboundHash } from './settings';
import { domainOf } from './text';

/* What the setup guide knows. Nothing is ticked off by hand: each step looks at whether the thing itself works. */

export const STEPS = [
  { slug: 'addresses', name: 'Your addresses' },
  { slug: 'sending', name: 'Sending' },
  { slug: 'worker', name: 'Receiving' },
  { slug: 'delivery', name: 'Backup and delivery' },
  { slug: 'move', name: 'Moving your mail' },
  { slug: 'test', name: 'Trying it out' },
] as const;
export type Step = (typeof STEPS)[number]['slug'];

export type Progress = {
  settings: Settings;
  /** Every domain you have an address on, and the one being set up. */
  domains: string[];
  domain: string | null;
  /** The first address on that domain. */
  address: string;
  dns: Domain | null;
  /** When the last email for this domain arrived. */
  received: number | null;
  done: Record<Step, boolean>;
};

export async function getProgress(wanted?: string): Promise<Progress> {
  const settings = await getSettings();
  const { addresses, accountId, token, lastTick } = settings;
  const domains = [...new Set(addresses.map(domainOf))];
  const domain = domains.find((d) => d === wanted) ?? domains[0] ?? null;
  const [dns, [mail]] = await Promise.all([
    domain ? lookUpDomain(domain) : null,
    query<{ sent: boolean; received: number | null }>(
      `SELECT coalesce(bool_or(m.outgoing), false) AS sent,
              (extract(epoch FROM max(m.created_at) FILTER (WHERE NOT m.outgoing)) * 1000)::float8 AS received
       FROM messages m JOIN threads t ON t.id = m.thread_id WHERE split_part(t.address, '@', 2) = $1`,
      [domain ?? ''],
    ),
  ]);
  const moved = dns?.incoming.to === 'cloudflare';
  return {
    settings, domains, domain, dns,
    address: addresses.find((a) => domainOf(a) === domain) ?? '',
    received: mail.received,
    done: {
      // Not being able to look a domain up doesn't mean something is wrong with it.
      addresses: dns?.dns === 'cloudflare' || dns?.dns === 'unknown',
      sending: !!accountId && !!token && mail.sent,
      worker: inboundHash(settings) !== null && lastTick !== null,
      // Only mail that arrives can prove this one.
      delivery: moved || mail.received !== null,
      move: moved,
      test: mail.received !== null,
    },
  };
}

/** Whether any email has ever arrived, which is when setting up is over. */
export const hasReceived = cache(async (): Promise<boolean> => {
  const [row] = await query<{ yes: boolean }>('SELECT EXISTS (SELECT 1 FROM messages WHERE NOT outgoing) AS yes');
  return row.yes;
});

/** Where Cloudflare can always reach this copy, and whether it can at all. */
export async function appAddress(): Promise<{ url: string; local: boolean }> {
  const h = await headers();
  const host = h.get('host') ?? '';
  const { VERCEL_PROJECT_PRODUCTION_URL: main, VERCEL_URL, VERCEL_BRANCH_URL } = process.env;
  // Vercel also gives each deployment an address of its own, which would stay on today's version for good.
  if (main && (host === VERCEL_URL || host === VERCEL_BRANCH_URL)) return { url: `https://${main}`, local: false };
  const url = `${h.get('x-forwarded-proto')?.split(',')[0] ?? 'http'}://${host}`;
  return { url, local: /^(localhost|.+\.local(host)?|\[.*\]|[\d.]+)$/.test(host.replace(/:\d+$/, '')) };
}
