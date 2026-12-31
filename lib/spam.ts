import { decode } from './html.ts';
import { domainOf, findLinks, htmlToText, oneLine, splitQuoted } from './text.ts';

/*
 * Looks for signs of spam in an email that just arrived. Ordinary mail also
 * says "verify your account" or "expires today", so words alone never decide:
 * something has to be wrong with how the email is made too.
 */

type About = { points: number; says: string; by?: 'words' | 'extra' };

const ABOUT = {
  forged: { points: 4, says: "It failed the check that it's really from this address." },
  yours: { points: 4, says: "It uses your own domain's name, but didn't come from there." },
  brand: { points: 4, says: "It uses a well-known company's name, but not that company's address." },
  same: { points: 4, says: 'Its button and its small print, like "Privacy", all open the same page.' },
  program: { points: 5, says: 'It has a file that could run on your computer.' },
  page: { points: 3, says: 'It has a web page as a file, which is often used to steal passwords.' },
  storage: { points: 3, says: "Its link opens a page in someone's file storage, not on the sender's site." },
  number: { points: 3, says: 'Its link opens a bare number instead of a website.' },
  disguised: { points: 2, says: 'A link shows one web address and opens another.' },
  free: { points: 2, says: "Its link opens a page on a free website, not on the sender's site." },
  short: { points: 2, says: 'A shortened link hides where it goes.' },
  prize: { points: 2, says: 'It promises something free, or a prize.', by: 'words' },
  account: { points: 2, says: 'It asks about your account or password.', by: 'words' },
  money: { points: 2, says: 'It talks about crypto or sending money.', by: 'words' },
  hurry: { points: 1, says: 'It pushes you to act fast.', by: 'words' },
  shouting: { points: 1, says: 'Its subject is shouting.', by: 'words' },
  stranger: { points: 1, says: "It doesn't know your name.", by: 'words' },
  unproven: { points: 2, says: 'Nothing proves who sent it.', by: 'extra' },
  cloudflare: { points: 2, says: 'Cloudflare thinks it looks like spam too.', by: 'extra' },
  list: { points: 1, says: "It says you signed up, but it isn't sent like a real mailing list.", by: 'extra' },
  replies: { points: 1, says: 'Replies would go to a different address.', by: 'extra' },
  first: { points: 1, says: "You haven't had mail from this address before.", by: 'extra' },
} satisfies Record<string, About>;
export type Sign = keyof typeof ABOUT;
const about = (sign: Sign): About => ABOUT[sign];

/** The most that words can add. */
const WORDS = 3;
const SPAM = 7;
const CAREFUL = 5;

export type Incoming = {
  fromName: string;
  fromAddr: string;
  replyTo: string | null;
  subject: string;
  text: string;
  html: string | null;
  /** Our own addresses. */
  ours: string[];
  files: string[];
  /** Whether it can be unsubscribed from the way mailing lists are. */
  listed: boolean;
  /** What Cloudflare found out about the sender. Empty when it said nothing. */
  checks: string;
  /** Cloudflare's own guess, from 0 to 5. */
  score: number;
  /** `well` is someone you've written to, or said isn't spam. `seen` has only written to you. */
  knows: 'well' | 'seen' | 'new';
};

/** Who runs a website: example.co.uk for shop.example.co.uk. A guess that's good enough to compare two. */
export function siteOf(host: string): string {
  const parts = host.toLowerCase().replace(/\.$/, '').split('.');
  const two = parts.length > 2 && parts.at(-1)!.length === 2 && /^(ac|co|com|edu|gov|ne|net|or|org)$/.test(parts.at(-2)!);
  return parts.slice(two ? -3 : -2).join('.');
}

const at = (hosts: string) => new RegExp(`(?:^|\\.)(?:${hosts})$`);
const STORAGE = at('s3[a-z0-9.-]*\\.amazonaws\\.com|storage\\.googleapis\\.com|(?:blob|web)\\.core\\.windows\\.net|r2\\.dev|backblazeb2\\.com|digitaloceanspaces\\.com|ipfs\\.io|dweb\\.link');
const FREE = at('weebly\\.com|wixsite\\.com|webflow\\.io|web\\.app|firebaseapp\\.com|pages\\.dev|workers\\.dev|netlify\\.app|vercel\\.app|github\\.io|glitch\\.me|blogspot\\.com|sites\\.google\\.com');
const SHORT = at('bit\\.ly|tinyurl\\.com|is\\.gd|cutt\\.ly|rebrand\\.ly|shorturl\\.at|rb\\.gy|t\\.ly');
/** Other mail services check links by sending them through these first. */
const WRAPPED = at('urldefense\\.com|urldefense\\.proofpoint\\.com|safelinks\\.protection\\.outlook\\.com|www\\.google\\.com|sendgrid\\.net|list-manage\\.com|mandrillapp\\.com|awstrack\\.me|pstmrk\\.it|exct\\.net');
const DOWNLOAD = /\.(?:pdf|zip|png|jpe?g|gif|webp|svg|csv|docx?|xlsx?|pptx?|mp[34]|mov|ics)$/i;
const SMALL_PRINT = /^(?:privacy|terms|help|support|contact|unsubscribe|legal|about|(?:manage |email )?preferences)\b.{0,24}$/i;

/** Names that fakes like to use. No banks: many send from more than one domain, and their alerts matter. */
const BRANDS = ['paypal', 'apple', 'amazon', 'microsoft', 'netflix', 'spotify', 'docusign', 'dhl', 'fedex', 'ups', 'usps', 'coinbase', 'metamask', 'facebook', 'instagram', 'linkedin', 'stripe', 'google'];
const BRAND = new RegExp(`^(${BRANDS.join('|')})(?:$|\\W+(?:365|account|alert|billing|customer|help|id|member|notification|pay|premium|prime|secur|service|support|team)|\\W*$)`, 'i');

const PRIZE = /\b(?:has|have|'ve|’ve) been (?:selected|chosen)\b|\byou(?:'ve|’ve| have)? won\b|\bclaim (?:your|it|now|the|\d)|\bfree (?:gift|months?|premium)\b|\bmonths? (?:free|of premium)\b|\b(?:lottery|jackpot|inheritance|congratulations)\b/i;
const ACCOUNT = /\b(?:confirm|verify|validate|update|unlock|restore|reactivate) (?:your|the) (?:\w+ )?(?:account|password|identity|mailbox|e-?mail|payment|billing|wallet|details)\b|\b(?:account|mailbox|password|wallet)\s+(?:\w+\s+){0,3}(?:suspended|locked|limited|disabled|deactivated|closed|full|expires?|expired)\b/i;
const MONEY = /\b(?:bitcoin|btc|usdt|crypto|western union|wire transfer|million (?:us )?dollars|investment (?:opportunity|plan)|next of kin)\b/i;
const HURRY = /\b(?:expires? (?:in|on|today|soon)|within \d+ (?:hours?|days?)|immediately|urgent(?:ly)?|limited (?:time|number)|final (?:notice|warning)|act now|last chance|will be closed today)\b/i;
const STRANGER = /^\s*(?:dear|hello|hi|attention)\s+(?:account holder|beneficiary|customer|client|friend|member|sir|user|valued|winner|\S{1,64}@)/im;

type Link = { url: URL; label: string };

function linksIn(html: string | null, text: string): Link[] {
  const links: Link[] = [];
  const add = (href: string, label: string) => {
    const link = /^\s*https?:/i.test(href) && URL.canParse(href.trim()) ? new URL(href.trim()) : null;
    if (link) links.push({ url: link, label: oneLine(label).slice(0, 200) });
  };
  if (!html) {
    for (const part of findLinks(text)) if (part.href) add(part.href, part.text);
    return links;
  }
  // Split rather than matched, so that an email made to be slow to read isn't.
  for (const part of html.slice(0, 400_000).split(/<a(?=\s)/i).slice(1, 400)) {
    const end = part.indexOf('>');
    const [, a, b, c] = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(part.slice(0, Math.min(end, 5000))) ?? [];
    const close = part.search(/<\/a\s*>/i);
    if (end > 0) add(decode(a ?? b ?? c ?? ''), htmlToText(part.slice(end + 1, close < 0 ? end + 1 : Math.min(close, end + 3000))));
  }
  return links;
}

/** The website a link says it opens, when what you see is an address. */
const shown = (label: string) => /^(?:https?:\/\/|www\.)([a-z0-9.-]+\.[a-z]{2,})(?:[/?:]|$)|^([a-z0-9.-]+\.(?:com|org|net|gov|edu))(?:\/|$)/i.exec(label)?.slice(1).find(Boolean);

function* signsIn(m: Incoming): Generator<Sign> {
  const from = domainOf(m.fromAddr).toLowerCase();
  const site = siteOf(from);
  const name = m.fromName.toLowerCase();
  const domains = m.ours.map(domainOf);
  const passed = (check: string) => new RegExp(`\\b${check}=pass\\b`, 'i').test(m.checks);
  const unproven = !!m.checks && !passed('dmarc') && !passed('dkim') && !passed('spf');
  const forged = /\bdmarc=fail\b/i.test(m.checks);

  if (forged) yield 'forged';
  if (unproven && !forged) yield 'unproven';
  if (domains.includes(from) ? forged || unproven : domains.some((d) => name.includes(d))) yield 'yours';
  const brand = BRAND.exec(m.fromName.trim())?.[1].toLowerCase();
  // facebookmail.com is real. paypal-help.com and paypalsecure.com aren't.
  if (brand && (!new RegExp(`^${brand}[a-z]*\\.`).test(site) || /account|alert|billing|help|login|secur|support|update|verif/.test(site))) yield 'brand';
  if (m.score >= 4) yield 'cloudflare';
  if (m.replyTo && siteOf(domainOf(m.replyTo)) !== site) yield 'replies';
  if (m.knows === 'new') yield 'first';

  if (m.files.some((f) => /\.(?:exe|scr|com|bat|cmd|msi|jar|js|jse|vbs?|wsf|hta|lnk|ps1|iso|img)$/i.test(f))) yield 'program';
  if (m.files.some((f) => /\.s?html?$/i.test(f))) yield 'page';

  const { fresh } = splitQuoted(m.text);
  const away = linksIn(m.html, fresh).filter((l) => siteOf(l.url.hostname) !== site);
  const opens = (hosts: RegExp) => away.some((l) => hosts.test(l.url.hostname) && !DOWNLOAD.test(l.url.pathname));
  if (opens(STORAGE)) yield 'storage';
  if (opens(FREE)) yield 'free';
  if (opens(SHORT)) yield 'short';
  if (away.some((l) => /^(?:[\d.]+|\[.*\])$/.test(l.url.hostname))) yield 'number';
  if (!m.listed && away.some((l) => {
    const says = shown(l.label);
    return says && ![siteOf(l.url.hostname), site].includes(siteOf(says)) && !WRAPPED.test(l.url.hostname);
  })) yield 'disguised';
  const pages = new Map<string, Set<string>>();
  for (const { url, label } of away) if (label) pages.set(url.href, (pages.get(url.href) ?? new Set()).add(label.toLowerCase()));
  if ([...pages.values()].some((labels) => labels.size > 2 && [...labels].filter((l) => SMALL_PRINT.test(l)).length > 1)) yield 'same';

  const words = `${m.subject}\n${fresh.slice(0, 20_000)}`;
  if (PRIZE.test(words)) yield 'prize';
  if (ACCOUNT.test(words)) yield 'account';
  if (MONEY.test(words)) yield 'money';
  if (HURRY.test(words)) yield 'hurry';
  if (STRANGER.test(fresh.slice(0, 500))) yield 'stranger';
  if (/!!!/.test(m.subject) || (m.subject.length > 11 && /[A-Z]/.test(m.subject) && m.subject === m.subject.toUpperCase())) yield 'shouting';
  if (!m.listed && /\bunsubscribe\b/i.test(words)) yield 'list';
}

/** `careful` stays in the inbox with a warning. The signs come strongest first. With `check` off, only a faked address is. */
export function judge(m: Incoming, check = true): { verdict: 'fine' | 'careful' | 'spam'; signs: Sign[] } {
  const signs = [...signsIn(m)].sort((a, b) => about(b).points - about(a).points);
  const serious = signs.filter((s) => s === 'forged' || (check && s === 'program'));
  if (m.knows === 'well' || !check) return { verdict: serious.length > 0 ? 'careful' : 'fine', signs: serious };
  const sum = (some: Sign[]) => some.reduce((n, s) => n + about(s).points, 0);
  const made = signs.some((s) => !about(s).by);
  const points = sum(signs.filter((s) => about(s).by !== 'words')) + Math.min(WORDS, sum(signs.filter((s) => about(s).by === 'words')));
  const verdict = made && points >= SPAM ? 'spam' : serious.length > 0 || (made && points >= CAREFUL) ? 'careful' : 'fine';
  return { verdict, signs: verdict === 'fine' ? [] : signs };
}

/** What to tell people about the signs saved with an email, the strongest ones only. */
export const explain = (signs: string, most = 4): string[] =>
  signs.split(' ').filter((s): s is Sign => Object.hasOwn(ABOUT, s)).slice(0, most).map((s) => about(s).says);
