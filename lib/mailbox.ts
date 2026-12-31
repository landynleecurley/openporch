import 'server-only';
import { randomUUID } from 'node:crypto';
import { cache } from 'react';
import { query } from './db';
import { decodeText, previewKind } from './files';
import { distrustSenders, filterSql, trustSenders } from './rules';
import { namesPlace, parseSearch, searchSql } from './search';
import { oneLine, splitQuoted } from './text';
import type { AttachmentRow, Count, Draft, FilterActions, MessageRow, ThreadRow, ThreadState, View } from './types';

export const PAGE_SIZE = 50;

const KEPT = `t.folder NOT IN ('spam', 'trash')`;
const WHERE: Record<Exclude<View, 'drafts' | 'scheduled'>, string> = {
  inbox: `t.folder = 'inbox' AND (t.snoozed_until IS NULL OR t.snoozed_until <= now())`,
  starred: `t.starred AND ${KEPT}`,
  snoozed: `t.snoozed_until > now() AND ${KEPT}`,
  sent: `t.has_sent AND ${KEPT}`,
  archive: `t.folder = 'archive'`,
  all: KEPT,
  spam: `t.folder = 'spam'`,
  trash: `t.folder = 'trash'`,
};
/** A conversation back from its snooze counts as new. */
const SORT = `greatest(t.last_at, CASE WHEN t.snoozed_until <= now() THEN t.snoozed_until END)`;

const THREAD = `t.id, t.address, t.subject, t.who, t.snippet, t.folder, t.unread, t.starred, t.muted,
  (extract(epoch FROM t.snoozed_until) * 1000)::float8 AS "snoozedUntil",
  (SELECT coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'color', l.color) ORDER BY lower(l.name)), '[]')
   FROM thread_labels tl JOIN labels l ON l.id = tl.label_id WHERE tl.thread_id = t.id) AS labels`;

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id);

/** One list: a sidebar view or a label, narrowed by address and search. */
export type ListQuery = {
  view: Exclude<View, 'drafts' | 'scheduled'> | 'label';
  label?: string; address?: string; search?: string; timeZone?: string;
  /** Which half of the inbox, when newsletters are kept apart. */
  tab?: 'main' | 'lists';
};

const FROM_LIST = 'EXISTS (SELECT 1 FROM messages m WHERE m.thread_id = t.id AND m.unsubscribe IS NOT NULL)';

function listWhere({ view, label, address, search, timeZone, tab }: ListQuery, add: (value: unknown) => string): string {
  let where = view === 'label'
    ? `${KEPT} AND EXISTS (SELECT 1 FROM thread_labels tl WHERE tl.thread_id = t.id AND tl.label_id = ${add(label)}::uuid)`
    : WHERE[view];
  if (tab && !search) where += ` AND ${tab === 'lists' ? '' : 'NOT '}${FROM_LIST}`;
  if (search) {
    const term = parseSearch(search);
    // A search looks everywhere except spam and trash, unless it or the list says otherwise.
    where = view === 'spam' || view === 'trash' ? WHERE[view] : namesPlace(term) ? 'true' : KEPT;
    where += ` AND EXISTS (SELECT 1 FROM messages m WHERE m.thread_id = t.id AND ${searchSql(term, add, timeZone)})`;
  }
  return address ? `${where} AND t.address = ${add(address)}::text` : where;
}

/** Newest first. Fetches one extra row so the caller can tell if there are more. */
export async function listThreads(list: ListQuery, page = 0): Promise<{ threads: ThreadRow[]; more: boolean }> {
  const params: unknown[] = [];
  const add = (value: unknown) => `$${params.push(value)}`;
  const where = listWhere(list, add);
  const rows = await query<ThreadRow>(
    `SELECT ${THREAD},
            EXISTS (
              SELECT 1 FROM attachments a JOIN messages m ON m.id = a.message_id
              -- Pictures placed inside the email, like a logo, don't count.
              WHERE m.thread_id = t.id
                AND NOT coalesce(position('cid:' || a.content_id IN m.body_html) > 0, false)
            ) AS "hasFiles",
            EXISTS (SELECT 1 FROM drafts d WHERE d.thread_id = t.id AND d.state IN ('draft', 'failed')) AS "hasDraft",
            (SELECT count(*)::int FROM messages m WHERE m.thread_id = t.id) AS count,
            (extract(epoch FROM ${SORT}) * 1000)::float8 AS at
     FROM threads t WHERE ${where}
     ORDER BY ${list.view === 'snoozed' && !list.search ? 't.snoozed_until' : `${SORT} DESC`}, t.id
     LIMIT ${PAGE_SIZE + 1} OFFSET ${add(page * PAGE_SIZE)}`,
    params,
  );
  return { threads: rows.slice(0, PAGE_SIZE), more: rows.length > PAGE_SIZE };
}

/** Every conversation in a list, for changing them all at once. */
export async function listIds(list: ListQuery): Promise<string[]> {
  const params: unknown[] = [];
  const where = listWhere(list, (value) => `$${params.push(value)}`);
  const rows = await query<{ id: string }>(`SELECT t.id FROM threads t WHERE ${where} LIMIT 10000`, params);
  return rows.map((r) => r.id);
}

export const getCounts = cache(() => query<Count>(
  `SELECT 'inbox' AS kind, t.address, '' AS label, count(*)::int AS n FROM threads t WHERE ${WHERE.inbox} AND t.unread GROUP BY t.address
   UNION ALL SELECT 'label', t.address, tl.label_id::text, count(*)::int FROM thread_labels tl JOIN threads t ON t.id = tl.thread_id
     WHERE t.unread AND ${KEPT} GROUP BY t.address, tl.label_id
   UNION ALL SELECT 'lists', t.address, '', count(*)::int FROM threads t WHERE ${WHERE.inbox} AND t.unread AND ${FROM_LIST} GROUP BY t.address
   UNION ALL SELECT 'spam', t.address, '', count(*)::int FROM threads t WHERE t.folder = 'spam' AND t.unread GROUP BY t.address
   UNION ALL SELECT 'drafts', from_addr, '', count(*)::int FROM drafts WHERE state IN ('draft', 'failed') GROUP BY from_addr
   UNION ALL SELECT 'scheduled', from_addr, '', count(*)::int FROM drafts WHERE state = 'queued' AND send_at > now() + interval '1 minute' GROUP BY from_addr`,
));

export async function lastReceived(): Promise<number | null> {
  const [row] = await query<{ at: number | null }>(
    'SELECT (extract(epoch FROM max(created_at)) * 1000)::float8 AS at FROM messages WHERE NOT outgoing',
  );
  return row?.at ?? null;
}

export const DRAFT = `d.id, d.kind, d.thread_id AS "threadId", d.quote_of AS "quoteOf", d.quote, d.from_addr AS "from",
  d.to_addrs AS "to", d.cc_addrs AS cc, d.bcc_addrs AS bcc, d.subject, d.html, d.state, d.error,
  (extract(epoch FROM d.send_at) * 1000)::float8 AS "sendAt", (extract(epoch FROM d.updated_at) * 1000)::float8 AS at,
  (SELECT coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name, 'type', f.type, 'size', octet_length(f.data)) ORDER BY f.name), '[]')
   FROM draft_files f WHERE f.draft_id = d.id) AS files`;

const MESSAGE = `id, outgoing, from_name AS "fromName", from_addr AS "fromAddr", reply_to AS "replyTo",
  to_addrs AS "toAddrs", cc_addrs AS "ccAddrs", bcc_addrs AS "bccAddrs", subject, body_text AS text,
  unsubscribe, unsubscribe_click AS "unsubscribeClick", undelivered,
  body_html AS html, message_id AS "messageId", refs, suspicious, signs,
  (extract(epoch FROM created_at) * 1000)::float8 AS at`;

/** Once per request: the page and its title both ask. */
export const getThread = cache(async (
  id: string,
): Promise<{ thread: ThreadRow; messages: MessageRow[]; draft: Draft | null } | null> => {
  if (!isId(id)) return null;
  const [threads, messages, attachments, drafts] = await Promise.all([
    query<ThreadRow>(
      `SELECT ${THREAD}, (extract(epoch FROM t.last_at) * 1000)::float8 AS at FROM threads t WHERE t.id = $1`,
      [id],
    ),
    query<Omit<MessageRow, 'attachments'>>(
      `SELECT ${MESSAGE} FROM messages WHERE thread_id = $1 ORDER BY created_at, id`,
      [id],
    ),
    query<AttachmentRow>(
      `SELECT a.id, a.message_id AS "messageId", a.name, a.type, a.size,
              a.content_id AS "contentId", a.data IS NOT NULL AS saved
       FROM attachments a JOIN messages m ON m.id = a.message_id
       WHERE m.thread_id = $1 ORDER BY a.name`,
      [id],
    ),
    query<Draft>(`SELECT ${DRAFT} FROM drafts d WHERE d.thread_id = $1 AND d.state IN ('draft', 'failed') ORDER BY d.updated_at DESC LIMIT 1`, [id]),
  ]);
  if (!threads[0]) return null;

  const readable = attachments.filter((a) => a.saved && ['text', 'table'].includes(previewKind(a.type, a.name)));
  if (readable.length > 0) {
    const starts = await query<{ id: string; start: string }>(
      `SELECT id, encode(substr(data, 1, 4000), 'base64') AS start FROM attachments WHERE id = ANY($1::uuid[])`,
      [readable.map((a) => a.id)],
    );
    for (const a of readable) {
      a.start = decodeText(Buffer.from(starts.find((s) => s.id === a.id)?.start ?? '', 'base64'));
    }
  }
  return {
    thread: threads[0],
    draft: drafts[0] ?? null,
    messages: messages.map((m) => ({
      ...m,
      attachments: attachments.filter((a) => a.messageId === m.id),
    })),
  };
});

export async function getAttachment(id: string) {
  if (!isId(id)) return null;
  const rows = await query<{ name: string; type: string; data: string | null }>(
    `SELECT name, type, encode(data, 'base64') AS data FROM attachments WHERE id = $1`,
    [id],
  );
  const row = rows[0];
  return row?.data == null ? null : { ...row, data: Buffer.from(row.data, 'base64') };
}

export type NewFile = {
  name: string;
  type: string;
  size: number;
  contentId?: string | null;
  /** Base64, or null when only its name is known. */
  data: string | null;
};

export type NewMessage = {
  /** An email being sent keeps its draft's ID. Its files move over and the draft goes. */
  draftId?: string;
  outgoing: boolean;
  /** The one of our addresses it was sent to, or from. */
  address: string;
  fromName: string;
  fromAddr: string;
  replyTo?: string | null;
  toAddrs: string;
  ccAddrs?: string;
  bccAddrs?: string;
  subject: string;
  text: string;
  html?: string | null;
  messageId: string;
  refs: string[];
  suspicious?: boolean;
  signs?: string;
  /** Starts its conversation in Spam. One that joins a conversation stays with it. */
  spam?: boolean;
  unsubscribe?: string | null;
  /** The sender takes one-click unsubscribing. */
  unsubscribeClick?: boolean;
  headers?: string | null;
  undelivered?: string;
  files: NewFile[];
  /** Put it in this conversation. Otherwise it's found from `refs`. */
  threadId?: string | null;
};

/**
 * Saves a message with its files, starting a conversation or joining one.
 * One statement, so a failure leaves nothing half-saved. Returns null when
 * this message is already here.
 */
export async function saveMessage(m: NewMessage): Promise<{ id: string; threadId: string } | null> {
  let threadId = m.threadId;
  if (!threadId && m.refs.length > 0) {
    const [found] = await query<{ id: string }>(
      `SELECT thread_id AS id FROM messages WHERE message_id = ANY($1::text[])
       ORDER BY created_at DESC LIMIT 1`,
      [m.refs],
    );
    threadId = found?.id;
  }
  const params: unknown[] = [];
  const add = (value: unknown, type = 'text') => `$${params.push(value)}::${type}`;
  const id = m.draftId ?? randomUUID();
  const thread = threadId ?? randomUUID();
  const [out, address, subject, from] = [add(m.outgoing, 'boolean'), add(m.address), add(m.subject), add(m.fromAddr)];
  const who = add(m.outgoing ? m.toAddrs : m.fromName || m.fromAddr);
  const snippet = add(oneLine(splitQuoted(m.text).fresh).slice(0, 160));

  const saveThread = !threadId
    ? `INSERT INTO threads (id, address, subject, who, snippet, folder, unread, has_sent)
       VALUES (${add(thread, 'uuid')}, ${address}, ${subject}, ${who}, ${snippet},
         CASE WHEN ${out} THEN 'sent'
              WHEN ${add(m.spam ?? false, 'boolean')} OR EXISTS (SELECT 1 FROM spam_senders WHERE address IN (lower(${from}), '@' || split_part(lower(${from}), '@', 2))) THEN 'spam' ELSE 'inbox' END,
         NOT ${out}, ${out})
       RETURNING id`
    : // A reply brings an archived, snoozed or deleted conversation back, but not a muted one or spam.
      `UPDATE threads SET snippet = ${snippet}, last_at = now(),
         who = CASE WHEN ${out} THEN who ELSE ${who} END,
         folder = CASE WHEN ${out} OR muted OR folder = 'spam' THEN folder ELSE 'inbox' END,
         snoozed_until = CASE WHEN ${out} THEN snoozed_until END,
         unread = NOT ${out}, has_sent = has_sent OR ${out},
         address = CASE WHEN ${out} THEN address ELSE ${address} END,
         subject = CASE WHEN subject = '' THEN ${subject} ELSE subject END
       WHERE id = ${add(thread, 'uuid')} RETURNING id`;

  try {
    await query(
      `WITH t AS (${saveThread}),
       m AS (
         INSERT INTO messages (id, thread_id, outgoing, from_name, from_addr, reply_to, to_addrs, cc_addrs, bcc_addrs,
                               subject, body_text, body_html, message_id, refs, suspicious, signs, unsubscribe, unsubscribe_click,
                               headers, undelivered)
         SELECT ${add(id, 'uuid')}, t.id, ${out}, ${add(m.fromName)}, ${from}, ${add(m.replyTo ?? null)}, ${add(m.toAddrs)},
                ${add(m.ccAddrs ?? '')}, ${add(m.bccAddrs ?? '')}, ${subject}, ${add(m.text)}, ${add(m.html ?? null)},
                ${add(m.messageId)}, ${add(m.refs.join(' '))}, ${add(m.suspicious ?? false, 'boolean')}, ${add(m.signs ?? '')},
                ${add(m.unsubscribe ?? null)}, ${add(m.unsubscribeClick ?? false, 'boolean')},
                ${add(m.headers ?? null)}, ${add(m.undelivered ?? '')}
         FROM t RETURNING id
       ), sent AS (DELETE FROM drafts WHERE id = ${add(m.draftId ?? null, 'uuid')})
       INSERT INTO attachments (message_id, name, type, size, content_id, data)
       SELECT m.id, f->>'name', f->>'type', (f->>'size')::int, f->>'contentId', decode(f->>'data', 'base64')
       FROM m, jsonb_array_elements(${add(JSON.stringify(m.files), 'text')}::jsonb) f
       UNION ALL
       SELECT m.id, f.name, f.type, octet_length(f.data), f.content_id, f.data
       FROM m, draft_files f WHERE f.draft_id = ${add(m.draftId ?? null, 'uuid')}`,
      params,
    );
    return { id, threadId: thread };
  } catch (err) {
    if ((err as { code?: string }).code === '23505') return null;
    throw err;
  }
}

const CHANGES = {
  read: 'unread = false',
  unread: 'unread = true',
  star: 'starred = true',
  unstar: 'starred = false',
  archive: `folder = 'archive', snoozed_until = NULL`,
  inbox: `folder = 'inbox', snoozed_until = NULL, muted = false`,
  spam: `folder = 'spam', snoozed_until = NULL, binned_at = now()`,
  trash: `folder = 'trash', snoozed_until = NULL, binned_at = now()`,
  mute: `muted = true, folder = CASE WHEN folder = 'inbox' THEN 'archive' ELSE folder END`,
  unmute: 'muted = false',
  snooze: `folder = 'inbox', snoozed_until = to_timestamp($2::float8 / 1000)`,
};
export type Change = keyof typeof CHANGES;
export const isChange = (c: unknown): c is Change => typeof c === 'string' && Object.hasOwn(CHANGES, c);

const sendersOf = async (ids: string[]) => (await query<{ address: string }>(
  'SELECT DISTINCT lower(from_addr) AS address FROM messages WHERE thread_id = ANY($1::uuid[]) AND NOT outgoing', [ids],
)).map((r) => r.address);

/** Remembers who sent these conversations, so their next email goes straight to spam. */
async function rememberSpam(ids: string[], ours: string[]): Promise<void> {
  const senders = (await sendersOf(ids)).filter((a) => !ours.includes(a));
  await query('INSERT INTO spam_senders SELECT unnest($1::text[]) ON CONFLICT DO NOTHING', [senders]);
  await distrustSenders(senders);
}
const forgetSpam = async (ids: string[]) =>
  query('DELETE FROM spam_senders WHERE address = ANY($1::text[])', [await sendersOf(ids)]);

/** Returns how they were, for undoing. `until` is when a snooze ends. */
export async function changeThreads(ids: string[], change: Change, { until = 0, ours = [] as string[] } = {}): Promise<ThreadState[]> {
  const before = await query<ThreadState>(
    `WITH old AS (SELECT * FROM threads WHERE id = ANY($1::uuid[])),
          new AS (UPDATE threads SET ${CHANGES[change]} WHERE id = ANY($1::uuid[]))
     SELECT id, folder, unread, starred, muted, (extract(epoch FROM snoozed_until) * 1000)::float8 AS "snoozedUntil" FROM old`,
    change === 'snooze' ? [ids, until] : [ids],
  );
  if (change === 'spam') await rememberSpam(ids, ours);
  const wereSpam = before.filter((t) => t.folder === 'spam').map((t) => t.id);
  if (change === 'inbox' && wereSpam.length > 0) {
    await forgetSpam(wereSpam);
    // Mail that says it's from you keeps its warning.
    await trustSenders((await sendersOf(wereSpam)).filter((a) => !ours.includes(a)));
  }
  return before;
}

/** Puts conversations back the way `changeThreads` found them. */
export async function restoreThreads(states: ThreadState[]): Promise<void> {
  const were = await query<{ id: string; folder: string }>(
    `WITH p AS (
       SELECT * FROM jsonb_to_recordset($1::text::jsonb)
         AS p(id uuid, folder text, unread boolean, starred boolean, muted boolean, "snoozedUntil" float8)
     ), old AS (SELECT id, folder FROM threads WHERE id IN (SELECT id FROM p)),
     new AS (
       UPDATE threads t SET folder = p.folder, binned_at = now(), unread = p.unread, starred = p.starred, muted = p.muted,
         snoozed_until = to_timestamp(p."snoozedUntil" / 1000) FROM p WHERE t.id = p.id
     )
     SELECT id, folder FROM old`,
    [JSON.stringify(states)],
  );
  const undone = were.filter((t) => t.folder === 'spam' && states.find((s) => s.id === t.id)?.folder !== 'spam');
  if (undone.length > 0) await forgetSpam(undone.map((t) => t.id));
  // It was spam after all.
  const again = were.filter((t) => t.folder !== 'spam' && states.find((s) => s.id === t.id)?.folder === 'spam');
  if (again.length > 0) await distrustSenders(await sendersOf(again.map((t) => t.id)));
}

/** For good. Only from the trash or spam. */
export async function deleteThreads(ids: string[] | 'trash' | 'spam'): Promise<void> {
  if (typeof ids === 'string') await query('DELETE FROM threads WHERE folder = $1', [ids]);
  else await query(`DELETE FROM threads WHERE id = ANY($1::uuid[]) AND folder IN ('trash', 'spam')`, [ids]);
}

/** What a filter does, as changes to conversations. The strongest move wins. */
async function applyActions(ids: string[], a: FilterActions): Promise<void> {
  const folder = a.trash ? `'trash'` : a.spam ? `'spam'` : null;
  const set = [
    folder ? `folder = ${folder}, binned_at = now()` : a.archive && a.neverSpam ? `folder = 'archive'`
      : a.archive ? `folder = CASE WHEN folder = 'inbox' THEN 'archive' ELSE folder END`
        : a.neverSpam && `folder = CASE WHEN folder = 'spam' THEN 'inbox' ELSE folder END`,
    a.read && 'unread = false',
    a.star && 'starred = true',
  ].filter(Boolean);
  if (set.length > 0) await query(`UPDATE threads SET ${set.join(', ')} WHERE id = ANY($1::uuid[])`, [ids]);
  if (a.label) {
    await query(
      `INSERT INTO thread_labels (thread_id, label_id)
       SELECT t, l.id FROM unnest($1::uuid[]) t, labels l WHERE l.id = $2::uuid ON CONFLICT DO NOTHING`,
      [ids, a.label],
    );
  }
}

/** Runs every filter on an email that just arrived. */
export async function runFilters(messageId: string, threadId: string): Promise<void> {
  const filters = await query<{ query: string; actions: FilterActions }>('SELECT query, actions FROM filters ORDER BY created_at');
  if (filters.length === 0) return;
  const params: unknown[] = [messageId];
  const add = (value: unknown) => `$${params.push(value)}`;
  const [hits] = await query<Record<string, boolean>>(
    `SELECT ${filters.map((f, i) => `(${filterSql(f.query, add)}) AS f${i}`).join(', ')}
     FROM messages m JOIN threads t ON t.id = m.thread_id WHERE m.id = $1::uuid`,
    params,
  );
  const labels = new Set<string>();
  const all: FilterActions = {};
  filters.forEach((f, i) => {
    if (!hits?.[`f${i}`]) return;
    if (f.actions.label) labels.add(f.actions.label);
    Object.assign(all, f.actions, { label: undefined });
  });
  if (all.neverSpam) all.spam = false;
  await applyActions([threadId], all);
  for (const label of labels) await applyActions([threadId], { label });
}

/** Runs a filter on the mail that's already here. Returns how many conversations it matched. */
export async function runFilterOnAll(search: string, actions: FilterActions): Promise<number> {
  const ids = await listIds({ view: 'all', search });
  if (ids.length > 0) await applyActions(ids, actions);
  return ids.length;
}

/** Empties trash and spam that is over 30 days old. */
export async function emptyOldBins(): Promise<void> {
  // Mail that a sender or filter put there hasn't been given a date yet.
  await query(`UPDATE threads SET binned_at = CASE WHEN folder IN ('trash', 'spam') THEN now() END
               WHERE (folder IN ('trash', 'spam')) <> (binned_at IS NOT NULL)`);
  await query(`DELETE FROM threads WHERE folder IN ('trash', 'spam') AND binned_at < now() - interval '30 days'`);
}

/** The newest unread conversation in the inbox, for notifications. */
export async function newestUnread(): Promise<Pick<ThreadRow, 'id' | 'who' | 'subject' | 'at'> | null> {
  const [row] = await query<Pick<ThreadRow, 'id' | 'who' | 'subject' | 'at'>>(
    `SELECT t.id, t.who, t.subject, (extract(epoch FROM ${SORT}) * 1000)::float8 AS at
     FROM threads t WHERE ${WHERE.inbox} AND t.unread ORDER BY ${SORT} DESC LIMIT 1`,
  );
  return row ?? null;
}

/** One email with everything it came with. */
export async function getMessage(id: string) {
  if (!isId(id)) return null;
  const [[message], files] = await Promise.all([
    query<MessageRow>(`SELECT ${MESSAGE}, headers FROM messages WHERE id = $1`, [id]),
    query<{ name: string; type: string; contentId: string | null; data: string }>(
      `SELECT name, type, content_id AS "contentId", encode(data, 'base64') AS data FROM attachments
       WHERE message_id = $1 AND data IS NOT NULL ORDER BY name`,
      [id],
    ),
  ]);
  return message ? { message, files } : null;
}

const EXPORTED = `FROM messages WHERE thread_id NOT IN (SELECT id FROM threads WHERE folder IN ('spam', 'trash'))`;

/** Every email an export has in it, oldest first. All years, or one. */
export const listForExport = async (year: number | null) => (await query<{ id: string }>(
  `SELECT id ${EXPORTED} AND ($1::int IS NULL OR extract(year FROM created_at AT TIME ZONE 'UTC') = $1) ORDER BY created_at, id`,
  [year],
)).map((m) => m.id);

export type Storage = { bytes: number; emails: number; files: number; fileBytes: number; years: number[] };

/** How much is kept. */
export async function getStorage(): Promise<Storage> {
  const [row] = await query<Storage>(
    `SELECT (SELECT coalesce(sum(pg_total_relation_size(oid)), 0)::float8 FROM pg_class WHERE relnamespace = current_schema()::regnamespace AND relkind = 'r') AS bytes,
            (SELECT count(*)::int FROM messages) AS emails, count(*)::int AS files, coalesce(sum(size), 0)::float8 AS "fileBytes",
            (SELECT coalesce(array_agg(DISTINCT extract(year FROM created_at AT TIME ZONE 'UTC')::int), '{}') ${EXPORTED}) AS years
     FROM attachments WHERE data IS NOT NULL`,
  );
  return { ...row, years: row.years.toSorted((a, b) => b - a) };
}
