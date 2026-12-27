import { BlockList, isIP } from 'node:net';
import type { MxRecord } from 'node:dns';
import { Resolver } from 'node:dns/promises';

export type Incoming =
  | { to: 'cloudflare' | 'nobody' | 'unknown' }
  | { to: 'elsewhere'; host: string };

/** Who the world's mail servers would deliver a domain's mail to. */
export function readMx(records: MxRecord[]): Incoming {
  // A lone empty record means "this domain takes no mail".
  const hosts = records
    .toSorted((a, b) => a.priority - b.priority)
    .map((r) => r.exchange.toLowerCase().replace(/\.$/, ''))
    .filter(Boolean);
  if (hosts.length === 0) return { to: 'nobody' };
  const other = hosts.find((h) => !h.endsWith('.mx.cloudflare.net'));
  return other ? { to: 'elsewhere', host: other } : { to: 'cloudflare' };
}

const SPF = 'include:_spf.mx.cloudflare.net';

/** The record that says who may send for a domain, with Cloudflare added. Null when there is none, or Cloudflare is in it. */
export function addToSpf(records: string[][]): { now: string; next: string } | null {
  // Long ones come in pieces.
  const now = records.map((r) => r.join('')).find((r) => /^v=spf1(\s|$)/i.test(r));
  if (!now || now.toLowerCase().includes(SPF)) return null;
  return { now, next: now.replace(/^v=spf1/i, (start) => `${start} ${SPF}`) };
}

export type Domain = {
  /** The domain as it's listed in Cloudflare, which for mail.example.com is example.com. */
  zone: string;
  /** Who answers for it: Cloudflare, the names of someone else's servers, or nobody because it doesn't exist. */
  dns: 'cloudflare' | 'nobody' | 'unknown' | string[];
  incoming: Incoming;
  /** Where its mail goes now, best first. */
  mx: MxRecord[];
  /** Whether Email Sending is turned on. */
  sending: boolean;
  spf: ReturnType<typeof addToSpf>;
  /** Whether mail you send is signed (DKIM), and what others are told to do with mail that only pretends to be yours (DMARC). */
  signed: boolean;
  dmarc: 'none' | 'quarantine' | 'reject' | null;
  /** It publishes a list of who may receive its mail (MTA-STS), and senders refuse anyone else. */
  strict: boolean;
};

const NOTHING: Omit<Domain, 'zone'> = { dns: 'unknown', incoming: { to: 'unknown' }, mx: [], sending: false, spf: null, signed: false, dmarc: null, strict: false };

/** What a domain's DMARC record asks for, or null without one. */
export function readDmarc(records: string[][]): Domain['dmarc'] {
  const record = records.map((r) => r.join('')).find((r) => /^v=DMARC1\s*;/i.test(r));
  if (!record) return null;
  const policy = /;\s*p\s*=\s*(quarantine|reject)\b/i.exec(record)?.[1].toLowerCase();
  return (policy as 'quarantine' | 'reject' | undefined) ?? 'none';
}

const missing = (err: unknown) => ['ENODATA', 'ENOTFOUND'].includes((err as { code?: string }).code ?? '');

/** What the internet knows about a domain. Gives up after a few seconds, so a page never waits long for it. */
export async function lookUpDomain(domain: string): Promise<Domain> {
  let timer: NodeJS.Timeout | undefined;
  const enough = new Promise<Domain>((resolve) => { timer = setTimeout(() => resolve({ zone: domain, ...NOTHING }), 6000); });
  return Promise.race([ask(domain), enough]).finally(() => clearTimeout(timer));
}

/** Asks the domain's own servers, so a change shows at once instead of when old answers expire. */
async function ask(domain: string): Promise<Domain> {
  let dns = new Resolver({ timeout: 2000, tries: 2 });
  let zone: string | null = null;
  let servers: string[] = [];
  let failed = false;
  for (let name = domain; !zone && name.includes('.'); name = name.slice(name.indexOf('.') + 1)) {
    try {
      servers = await dns.resolveNs(name);
      if (servers.length > 0) zone = name;
    } catch (err) {
      if (!missing(err)) { failed = true; break; }
    }
  }
  const usual = dns;
  if (zone) {
    try {
      const ips = (await Promise.all(servers.slice(0, 2).map((s) => usual.resolve4(s)))).flat();
      dns = new Resolver({ timeout: 2000, tries: 1 });
      dns.setServers(ips);
      await dns.resolveSoa(zone);
    } catch {
      // Some networks only let you ask their own server.
      dns = usual;
    }
  }
  /** Null when nobody answered, which isn't the same as there being nothing. */
  const get = <T>(answer: Promise<T[]>) => answer.catch((err) => (missing(err) ? [] : null));
  // A subdomain without a DMARC record goes by its parent's.
  const policies = [...new Set([domain, zone ?? domain])].map((name) => get(dns.resolveTxt(`_dmarc.${name}`)));
  const [mx, bounces, texts, sts, key, ...dmarc] = await Promise.all([
    get(dns.resolveMx(domain)), get(dns.resolveMx(`cf-bounce.${domain}`)), get(dns.resolveTxt(domain)), get(dns.resolveTxt(`_mta-sts.${domain}`)),
    get(dns.resolveTxt(`cf-bounce._domainkey.${domain}`)), ...policies,
  ]);
  return {
    zone: zone ?? domain,
    dns: failed ? 'unknown' : !zone ? 'nobody' : servers.some((s) => /\.ns\.cloudflare\.com$/i.test(s)) ? 'cloudflare' : servers,
    incoming: mx ? readMx(mx) : { to: 'unknown' },
    mx: (mx ?? []).toSorted((a, b) => a.priority - b.priority),
    sending: readMx(bounces ?? []).to === 'cloudflare',
    spf: addToSpf(texts ?? []),
    signed: !!key?.some((r) => /p=[^;\s]/.test(r.join(''))),
    dmarc: dmarc.map((records) => readDmarc(records ?? [])).find(Boolean) ?? null,
    strict: !!sts?.length,
  };
}

const PRIVATE = new BlockList();
for (const [net, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3],
] as const) PRIVATE.addSubnet(net, bits, 'ipv4');

/** Only ordinary public addresses. IPv6 is left out: every sender worth trusting has IPv4. */
export const isPublic = (ip: string) => isIP(ip) === 4 && !PRIVATE.check(ip, 'ipv4');
