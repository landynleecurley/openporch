import 'server-only';
import { query } from './db';
import { cleanHtml, escapeHtml, isPlain, quotedHtml, textToHtml, writtenText } from './html';
import { DRAFT, getThread, saveMessage } from './mailbox';
import { send } from './send';
import { getSettings } from './settings';
import { MAX_FILES_BYTES, parseRecipients } from './text';
import type { Draft, MessageRow } from './types';

/*
 * Everything you write is a draft first. Sending marks it `queued` for a
 * moment ahead, or for the time you scheduled, and `sendDue` sends what is due.
 */

/** An email you can still take back is in neither list: it's about to go. */
const LISTS = {
  drafts: `d.state IN ('draft', 'failed')`,
  scheduled: `d.state = 'queued' AND d.send_at > now() + interval '1 minute'`,
};

export const listDrafts = (list: keyof typeof LISTS, address = '') => query<Draft>(
  `SELECT ${DRAFT} FROM drafts d WHERE ${LISTS[list]} AND $1 IN ('', d.from_addr)
   ORDER BY ${list === 'drafts' ? 'd.updated_at DESC' : 'd.send_at'} LIMIT 200`, [address],
);

export async function getDraft(id: string): Promise<Draft | null> {
  const [row] = await query<Draft>(`SELECT ${DRAFT} FROM drafts d WHERE d.id = $1`, [id]);
  return row ?? null;
}

export type DraftInput = Pick<
  Draft, 'id' | 'kind' | 'threadId' | 'quoteOf' | 'quote' | 'from' | 'to' | 'cc' | 'bcc' | 'subject' | 'html'
>;

/** False when it's no longer a draft, because it's on its way. */
export async function saveDraft(d: DraftInput): Promise<boolean> {
  const rows = await query(
    `INSERT INTO drafts AS d (id, kind, thread_id, quote_of, quote, from_addr, to_addrs, cc_addrs, bcc_addrs, subject, html)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (id) DO UPDATE SET quote = $5, from_addr = $6, to_addrs = $7, cc_addrs = $8, bcc_addrs = $9,
       subject = $10, html = $11, state = 'draft', error = NULL, send_at = NULL, updated_at = now()
     WHERE d.state IN ('draft', 'failed') RETURNING 1`,
    [d.id, d.kind, d.threadId, d.quoteOf, d.quote, d.from, d.to, d.cc, d.bcc, d.subject, cleanHtml(d.html)],
  );
  return rows.length > 0;
}

export const deleteDraft = (id: string) => query(`DELETE FROM drafts WHERE id = $1 AND state <> 'sending'`, [id]);

/** Null when it has gone already. Works for scheduled email too. */
export async function takeBack(id: string): Promise<Draft | null> {
  const [row] = await query<Draft>(
    `UPDATE drafts d SET state = 'draft', send_at = NULL, updated_at = now() WHERE d.id = $1 AND d.state = 'queued' RETURNING ${DRAFT}`,
    [id],
  );
  return row ?? null;
}

export async function queueDraft(id: string, at: number): Promise<boolean> {
  const rows = await query(
    `UPDATE drafts SET state = 'queued', send_at = to_timestamp($2::float8 / 1000), error = NULL
     WHERE id = $1 AND state IN ('draft', 'queued', 'failed') RETURNING 1`,
    [id, at],
  );
  return rows.length > 0;
}

/** Adds one piece of a file. Pieces have to come in order. */
export async function addFilePiece(
  f: { id: string; draftId: string; name: string; type: string; inline: boolean; at: number }, piece: Buffer,
): Promise<boolean> {
  const data = piece.toString('base64');
  const room = `(SELECT coalesce(sum(octet_length(data)), 0) FROM draft_files WHERE draft_id = $2) + $4 <= ${MAX_FILES_BYTES}
    AND EXISTS (SELECT 1 FROM drafts WHERE id = $2 AND state IN ('draft', 'failed'))`;
  const rows = f.at === 0
    ? await query(
        `INSERT INTO draft_files (id, draft_id, name, type, content_id, data)
         SELECT $1::uuid, $2::uuid, $5, $6, $7, decode($3, 'base64') WHERE ${room} ON CONFLICT DO NOTHING RETURNING 1`,
        [f.id, f.draftId, data, piece.length, f.name, f.type, f.inline ? f.id : null],
      )
    : await query(
        `UPDATE draft_files SET data = data || decode($3, 'base64')
         WHERE id = $1 AND draft_id = $2 AND octet_length(data) = $5 AND ${room} RETURNING 1`,
        [f.id, f.draftId, data, piece.length, f.at],
      );
  return rows.length > 0;
}

export const deleteDraftFile = (id: string) => query('DELETE FROM draft_files WHERE id = $1', [id]);

export async function getDraftFile(id: string) {
  const [row] = await query<{ name: string; type: string; data: string }>(
    `SELECT name, type, encode(data, 'base64') AS data FROM draft_files WHERE id = $1`,
    [id],
  );
  return row ? { ...row, data: Buffer.from(row.data, 'base64') } : null;
}

/** A forwarded email takes its files along, as far as they fit. */
export const copyFiles = (messageId: string, draftId: string) =>
  query(
    `INSERT INTO draft_files (id, draft_id, name, type, content_id, data)
     SELECT gen_random_uuid(), $2, name, type, content_id, data FROM (
       SELECT *, sum(octet_length(data)) OVER (ORDER BY octet_length(data), id) AS total
       FROM attachments WHERE message_id = $1 AND data IS NOT NULL
     ) a WHERE total <= ${MAX_FILES_BYTES}`,
    [messageId, draftId],
  );

/** The email underneath a reply or forward, as HTML and as text. */
function quoted(m: MessageRow, kind: Draft['kind']): { html: string; text: string } {
  const who = m.fromName ? `${m.fromName} <${m.fromAddr}>` : m.fromAddr;
  const date = (options: Intl.DateTimeFormatOptions) => new Date(m.at).toLocaleString('en-US', { timeZone: 'UTC', ...options });
  let body = m.html ? quotedHtml(m.html) : textToHtml(m.text);
  if (kind === 'forward') {
    const head = [
      '---------- Forwarded message ---------', `From: ${who}`,
      `Date: ${date({ dateStyle: 'medium', timeStyle: 'short' })} UTC`, `Subject: ${m.subject}`, `To: ${m.toAddrs}`,
      ...(m.ccAddrs ? [`Cc: ${m.ccAddrs}`] : []),
    ].join('\n');
    return { html: `<br><div class="gmail_quote">${textToHtml(head)}<br>${body}</div>`, text: `\n\n${head}\n\n${m.text}` };
  }
  // Its own pictures aren't sent back, so don't leave holes where they were.
  body = body.replace(/<img\b[^>]*\bcid:[^>]*>/gi, '');
  const line = `On ${date({ month: 'short', day: 'numeric', year: 'numeric' })}, ${m.fromName || m.fromAddr} wrote:`;
  return {
    html: `<br><div class="gmail_quote"><div>${escapeHtml(line)}</div><blockquote type="cite" style="margin:0 0 0 .8ex;border-left:1px solid #ccc;padding-left:1ex">${body}</blockquote></div>`,
    text: `\n\n${line}\n${m.text.slice(0, 50_000).split('\n').map((l) => `> ${l}`).join('\n')}`,
  };
}

/** What stops this from being sent, or null. */
export async function draftProblem(d: Draft): Promise<string | null> {
  if (!(await getSettings()).addresses.includes(d.from)) return 'Choose which address to send from.';
  const all = [d.to, d.cc, d.bcc].map(parseRecipients);
  const bad = all.flatMap((r) => r.bad)[0];
  if (bad) return `"${bad}" isn't an email address.`;
  const count = all.reduce((n, r) => n + r.ok.length, 0);
  if (count === 0) return 'Add who this is to.';
  if (count > 50) return 'That is more than 50 people. Send it in smaller groups.';
  if (!writtenText(d.html) && d.files.length === 0 && !d.quoteOf && !/<img/.test(d.html)) return 'Write a message first.';
  return null;
}

/** Sends one claimed draft. Returns why it couldn't. */
async function deliver(d: Draft): Promise<string | null> {
  const problem = await draftProblem(d);
  if (problem) return problem;
  const files = await query<{ id: string; name: string; type: string; contentId: string | null; data: string }>(
    `SELECT id, name, type, content_id AS "contentId", encode(data, 'base64') AS data FROM draft_files WHERE draft_id = $1 ORDER BY name`,
    [d.id],
  );
  const conversation = d.threadId ? await getThread(d.threadId) : null;
  const original = d.quote ? conversation?.messages.find((m) => m.id === d.quoteOf) : undefined;
  const quote = original ? quoted(original, d.kind) : { html: '', text: '' };

  const html = cleanHtml(d.html).replace(/src="\/draft-files\/([0-9a-f-]{36})"/g, 'src="cid:$1"');
  const text = writtenText(d.html) + quote.text;
  const [to, cc, bcc] = [d.to, d.cc, d.bcc].map((list) => parseRecipients(list).ok);
  const subject = d.subject || '(no subject)';
  const refs = conversation?.messages.map((m) => m.messageId) ?? [];
  const full = html + quote.html;
  // A picture taken out of the text again would otherwise arrive as a mystery file.
  const used = files.filter((f) => !f.contentId || full.includes(`cid:${f.contentId}`));
  await query('DELETE FROM draft_files WHERE draft_id = $1 AND NOT id = ANY($2::uuid[])', [d.id, used.map((f) => f.id)]);
  const result = await send({ from: d.from, to, cc, bcc, subject, text, html: `<div dir="auto">${full}</div>`, refs, files: used });
  if (!result.ok) return result.error;

  try {
    await saveMessage({
      draftId: d.id, outgoing: true, address: d.from, fromName: '', fromAddr: d.from,
      toAddrs: (to.length > 0 ? to : cc.length > 0 ? cc : bcc).join(', '), ccAddrs: to.length > 0 ? cc.join(', ') : '', bccAddrs: bcc.join(', '),
      subject, text, html: isPlain(html) && !(d.kind === 'forward' && original?.html) ? null : full,
      messageId: result.messageId, refs, undelivered: result.refused.join(', '), files: [], threadId: conversation?.thread.id,
    });
    return null;
  } catch (err) {
    // It has gone out: offering to send it again would send it twice.
    console.error('Sent but not saved', err);
    return "This was sent, but a copy couldn't be saved. Discard it here.";
  }
}

/** Sends everything whose time has come. Safe to call from several places at once. */
export async function sendDue(): Promise<void> {
  await query(
    `UPDATE drafts SET state = 'failed', error = $1 WHERE state = 'sending' AND updated_at < now() - interval '5 minutes'`,
    ["This may or may not have been sent. Check Cloudflare's activity log before trying again."],
  );
  for (let i = 0; i < 25; i++) {
    const [draft] = await query<Draft>(
      `UPDATE drafts d SET state = 'sending', updated_at = now() WHERE d.id = (
         SELECT id FROM drafts WHERE state = 'queued' AND send_at <= now() ORDER BY send_at LIMIT 1 FOR UPDATE SKIP LOCKED
       ) RETURNING ${DRAFT}`,
    );
    if (!draft) return;
    let error: string | null;
    try {
      error = await deliver(draft);
    } catch (err) {
      console.error('Sending failed', err);
      error = "The email wasn't sent. Try again in a moment.";
    }
    if (error) await query(`UPDATE drafts SET state = 'failed', send_at = NULL, error = $2, updated_at = now() WHERE id = $1`, [draft.id, error]);
  }
}

export type SendStatus = { state: 'waiting' } | { state: 'sent'; thread: string; undelivered: string } | { state: 'failed'; error: string } | { state: 'gone' };

export async function sendStatus(id: string): Promise<SendStatus> {
  const [sent] = await query<{ thread: string; undelivered: string }>(
    'SELECT thread_id AS thread, undelivered FROM messages WHERE id = $1',
    [id],
  );
  if (sent) return { state: 'sent', ...sent };
  const draft = await getDraft(id);
  if (!draft) return { state: 'gone' };
  return draft.state === 'failed' ? { state: 'failed', error: draft.error ?? '' } : { state: 'waiting' };
}
