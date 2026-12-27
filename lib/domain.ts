import { Resolver } from 'node:dns/promises';

export type Incoming =
  | { to: 'cloudflare' | 'nobody' | 'unknown' }
  | { to: 'elsewhere'; host: string };

/** Who the world's mail servers would deliver a domain's mail to. */
export function readMx(records: { exchange: string; priority: number }[]): Incoming {
  // A lone empty record means "this domain takes no mail".
  const hosts = records
    .toSorted((a, b) => a.priority - b.priority)
    .map((r) => r.exchange.toLowerCase().replace(/\.$/, ''))
    .filter(Boolean);
  if (hosts.length === 0) return { to: 'nobody' };
  const other = hosts.find((h) => !h.endsWith('.mx.cloudflare.net'));
  return other ? { to: 'elsewhere', host: other } : { to: 'cloudflare' };
}

export async function lookUpIncoming(domain: string): Promise<Incoming> {
  try {
    return readMx(await new Resolver({ timeout: 2000, tries: 2 }).resolveMx(domain));
  } catch (err) {
    const code = (err as { code?: string }).code;
    return { to: code === 'ENODATA' || code === 'ENOTFOUND' ? 'nobody' : 'unknown' };
  }
}
