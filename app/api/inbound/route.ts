import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import PostalMime, { type Address } from 'postal-mime';
import { answerWhileAway } from '@/lib/automatic';
import { getThread, runFilters, saveMessage } from '@/lib/mailbox';
import { DEMO } from '@/lib/config';
import { fromCloudflare, getSettings } from '@/lib/settings';
import { EMAIL_RE, clean, failedChecks, htmlToText, isAutomatic, messageIds, oneLine } from '@/lib/text';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/* Every email for our addresses, posted here as raw MIME by workers/inbound.js. */

/** Under Vercel's 4.5 MB cap. The Worker sends at most 4 MB. */
const MAX_BYTES = 4_200_000;
const MAX_TEXT = 200_000;
const MAX_HTML = 1_500_000;

const list = (addresses: Address[] | undefined) =>
  (addresses ?? [])
    .flatMap((a) => (a.group ? a.group : [a]))
    .map((a) => clean(a.address))
    .filter(Boolean)
    .join(', ')
    .slice(0, 2000);

/** The top of the email, kept for "Show original". */
function headersOf(raw: Buffer): string {
  const end = raw.subarray(0, 100_000).toString('latin1').search(/\r?\n\r?\n/);
  return clean(raw.subarray(0, end < 0 ? 0 : end).toString('utf8')).slice(0, 50_000);
}

export async function POST(request: Request) {
  if (DEMO) return Response.json({ error: 'Not in the demo' }, { status: 404 });
  const settings = await getSettings();
  if (!fromCloudflare(request, settings)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  const raw = Buffer.from(await request.arrayBuffer());
  if (raw.length === 0 || raw.length > MAX_BYTES) {
    return Response.json({ error: 'Bad size' }, { status: 413 });
  }
  // The Worker cuts huge emails short, which ruins the last file in them.
  const cutShort = request.headers.get('x-truncated') === '1';

  const email = await PostalMime.parse(raw, { attachmentEncoding: 'base64' });
  const header = (key: string) => email.headers.find((h) => h.key === key)?.value;
  const from = clean(email.from?.address);
  const sentTo = (request.headers.get('x-envelope-to') ?? '').trim().toLowerCase();
  const html = clean(email.html).slice(0, MAX_HTML) || null;
  const text = (clean(email.text) || htmlToText(html ?? '')).slice(0, MAX_TEXT);
  const replyTo = clean(email.replyTo?.[0]?.address);

  const address = settings.addresses.includes(sentTo) ? sentTo : (settings.addresses[0] ?? sentTo);
  const suspicious = failedChecks(header('authentication-results'));
  const messageId = clean(email.messageId) || `<${createHash('sha256').update(raw).digest('hex')}@no-id>`;
  const refs = [...new Set([...messageIds(email.references), ...messageIds(email.inReplyTo)])].slice(-50);

  const saved = await saveMessage({
    outgoing: false,
    address,
    fromName: oneLine(clean(email.from?.name)).slice(0, 200),
    fromAddr: from.slice(0, 320) || 'unknown sender',
    replyTo: EMAIL_RE.test(replyTo) && replyTo.toLowerCase() !== from.toLowerCase() ? replyTo : null,
    toAddrs: list(email.to) || sentTo,
    ccAddrs: list(email.cc),
    subject: oneLine(clean(email.subject)).slice(0, 500),
    text,
    html,
    // The same email delivered twice is saved once.
    messageId,
    refs,
    suspicious,
    unsubscribe: header('list-unsubscribe')?.slice(0, 2000) || null,
    unsubscribeClick: /^\s*List-Unsubscribe=One-Click\s*$/i.test(header('list-unsubscribe-post') ?? ''),
    headers: headersOf(raw),
    files: email.attachments.map((a, i) => {
      const data = String(a.content);
      const broken = cutShort && i === email.attachments.length - 1;
      return {
        name: oneLine(clean(a.filename)).slice(0, 200) || 'attachment',
        type: clean(a.mimeType) || 'application/octet-stream',
        size: Buffer.byteLength(data, 'base64'),
        contentId: clean(a.contentId).replace(/^<|>$/g, '') || null,
        data: broken ? null : data,
      };
    }),
  });
  if (saved) {
    // The email is safe by now, so trouble here mustn't ask for it to be delivered again.
    try {
      await runFilters(saved.id, saved.threadId);
    } catch (err) {
      console.error('Filters failed', err);
    }
    const direct = `${list(email.to)}, ${list(email.cc)}`.toLowerCase().split(', ').includes(address);
    if (direct && !suspicious && EMAIL_RE.test(from) && !isAutomatic(header, from)) {
      after(async () => {
        const now = await getThread(saved.threadId);
        if (!now || now.thread.folder === 'spam' || now.thread.folder === 'trash') return;
        await answerWhileAway({ from: EMAIL_RE.test(replyTo) ? replyTo : from, to: address, subject: clean(email.subject), messageId, refs });
      });
    }
    revalidatePath('/', 'layout');
  }
  return Response.json({ saved: !!saved });
}
