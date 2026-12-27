import { BlockList, isIP } from 'node:net';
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

const PRIVATE = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) PRIVATE.addSubnet(net, bits, 'ipv4');

/** Only ordinary public addresses. IPv6 is left out: every sender worth trusting has IPv4. */
export const isPublic = (ip: string) => isIP(ip) === 4 && !PRIVATE.check(ip, 'ipv4');
