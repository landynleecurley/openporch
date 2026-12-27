import 'server-only';
import { randomUUID } from 'node:crypto';
import { cache } from 'react';
import { query } from './db';
import { previewKind } from './files';
import { oneLine, splitQuoted } from './text';
import type { AttachmentRow, Folder, MessageRow, ThreadRow } from './types';

export const PAGE_SIZE = 50;

const WHERE: Record<Folder, string> = {
  inbox: `t.folder = 'inbox'`,
  starred: `t.starred AND t.folder <> 'trash'`,
  sent: `t.has_sent AND t.folder <> 'trash'`,
  archive: `t.folder = 'archive'`,
  trash: `t.folder = 'trash'`,
};

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isId = (id: unknown): id is string => typeof id === 'string' && UUID.test(id);

/** Newest first. Fetches one extra row so the caller can tell if there are more. */
export async function listThreads(
  folder: Folder,
  { address = '', search = '', page = 0 } = {},
): Promise<{ threads: ThreadRow[]; more: boolean }> {
  const params: unknown[] = [];
  const add = (value: unknown) => `$${params.push(value)}`;
  // A search looks everywhere except the trash, unless you're in it.
  let where = search && folder !== 'trash' ? `t.folder <> 'trash'` : WHERE[folder];
  if (address) where += ` AND t.address = ${add(address)}`;
  if (search) {
    const like = add(`%${search.replace(/[\\%_]/g, '\\$&')}%`);
    where += ` AND (t.subject ILIKE ${like} OR EXISTS (
      SELECT 1 FROM messages m WHERE m.thread_id = t.id AND
        (m.body_text ILIKE ${like} OR m.from_name ILIKE ${like} OR m.from_addr ILIKE ${like} OR m.to_addrs ILIKE ${like})))`;
  }
  const rows = await query<ThreadRow>(
    `SELECT t.id, t.address, t.subject, t.who, t.snippet, t.folder, t.unread, t.starred,
            EXISTS (
              SELECT 1 FROM attachments a JOIN messages m ON m.id = a.message_id
              -- Pictures placed inside the email, like a logo, don't count.
              WHERE m.thread_id = t.id
                AND NOT coalesce(position('cid:' || a.content_id IN m.body_html) > 0, false)
            ) AS "hasFiles",
            (extract(epoch FROM t.last_at) * 1000)::float8 AS at
     FROM threads t WHERE ${where}
     ORDER BY t.last_at DESC, t.id LIMIT ${PAGE_SIZE + 1} OFFSET ${add(page * PAGE_SIZE)}`,
    params,
  );
  return { threads: rows.slice(0, PAGE_SIZE), more: rows.length > PAGE_SIZE };
}

export async function unreadCounts(): Promise<Record<string, number>> {
  const rows = await query<{ address: string; n: number }>(
    `SELECT address, count(*)::int AS n FROM threads WHERE folder = 'inbox' AND unread GROUP BY address`,
  );
  return Object.fromEntries(rows.map((r) => [r.address, r.n]));
}

export async function lastReceived(): Promise<number | null> {
  const [row] = await query<{ at: number | null }>(
    'SELECT (extract(epoch FROM max(created_at)) * 1000)::float8 AS at FROM messages WHERE NOT outgoing',
  );
  return row?.at ?? null;
}

/** Once per request: the page and its title both ask. */
export const getThread = cache(async (
  id: string,
): Promise<{ thread: ThreadRow; messages: MessageRow[] } | null> => {
  if (!isId(id)) return null;
  const [threads, messages, attachments] = await Promise.all([
    query<ThreadRow>(
      `SELECT id, address, subject, who, snippet, folder, unread, starred,
              (extract(epoch FROM last_at) * 1000)::float8 AS at
       FROM threads WHERE id = $1`,
      [id],
    ),
    query<Omit<MessageRow, 'attachments'>>(
      `SELECT id, outgoing, from_name AS "fromName", from_addr AS "fromAddr", reply_to AS "replyTo",
              to_addrs AS "toAddrs", cc_addrs AS "ccAddrs", subject, body_text AS text,
              body_html AS html, message_id AS "messageId", refs, suspicious,
              (extract(epoch FROM created_at) * 1000)::float8 AS at
       FROM messages WHERE thread_id = $1 ORDER BY created_at, id`,
      [id],
    ),
    query<AttachmentRow>(
      `SELECT a.id, a.message_id AS "messageId", a.name, a.type, a.size,
              a.content_id AS "contentId", a.data IS NOT NULL AS saved
       FROM attachments a JOIN messages m ON m.id = a.message_id
       WHERE m.thread_id = $1 ORDER BY a.name`,
      [id],
    ),
  ]);
  if (!threads[0]) return null;

  const readable = attachments.filter((a) => a.saved && ['text', 'table'].includes(previewKind(a.type, a.name)));
  if (readable.length > 0) {
    const starts = await query<{ id: string; start: string }>(
      `SELECT id, encode(substr(data, 1, 4000), 'base64') AS start FROM attachments WHERE id = ANY($1::uuid[])`,
      [readable.map((a) => a.id)],
    );
    for (const a of readable) {
      const bytes = Buffer.from(starts.find((s) => s.id === a.id)?.start ?? '', 'base64');
      // Excel saves some text files as UTF-16. The cut can land inside a character.
      const utf16 = bytes[0] === 0xff && bytes[1] === 0xfe;
      a.start = new TextDecoder(utf16 ? 'utf-16le' : 'utf-8').decode(bytes).replace(/\uFFFD+$/, '');
    }
  }
  return {
    thread: threads[0],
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
  outgoing: boolean;
  /** The one of our addresses it was sent to, or from. */
  address: string;
  fromName: string;
  fromAddr: string;
  replyTo?: string | null;
  toAddrs: string;
  ccAddrs?: string;
  subject: string;
  text: string;
  html?: string | null;
  messageId: string;
  refs: string[];
  suspicious?: boolean;
  files: NewFile[];
  /** Put it in this conversation. Otherwise it's found from `refs`. */
  threadId?: string;
};

/**
 * Saves a message with its files, starting a conversation or joining one.
 * One statement, so a failure leaves nothing half-saved. Returns null when
 * this message is already here.
 */
export async function saveMessage(m: NewMessage): Promise<string | null> {
  let threadId = m.threadId;
  if (!threadId && m.refs.length > 0) {
    const [found] = await query<{ id: string }>(
      `SELECT thread_id AS id FROM messages WHERE message_id = ANY($1::text[])
       ORDER BY created_at DESC LIMIT 1`,
      [m.refs],
    );
    threadId = found?.id;
  }
  const isNew = !threadId;
  const id = threadId ?? randomUUID();
  const who = m.outgoing ? m.toAddrs : m.fromName || m.fromAddr;

  const saveThread = isNew
    ? `INSERT INTO threads (id, address, subject, who, snippet, folder, unread, has_sent)
       VALUES ($2, $16, $9, $17, $18, CASE WHEN $3 THEN 'sent' ELSE 'inbox' END, NOT $3, $3)
       RETURNING id`
    : // A reply brings an archived or deleted conversation back.
      `UPDATE threads SET snippet = $18, last_at = now(),
         who = CASE WHEN $3 THEN who ELSE $17 END,
         folder = CASE WHEN $3 THEN folder ELSE 'inbox' END,
         unread = NOT $3, has_sent = has_sent OR $3,
         address = CASE WHEN $3 THEN address ELSE $16 END,
         subject = CASE WHEN subject = '' THEN $9 ELSE subject END
       WHERE id = $2 RETURNING id`;

  try {
    await query(
      `WITH t AS (${saveThread}),
       m AS (
         INSERT INTO messages (id, thread_id, outgoing, from_name, from_addr, reply_to, to_addrs,
                               cc_addrs, subject, body_text, body_html, message_id, refs, suspicious)
         SELECT $1::uuid, t.id, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14 FROM t
         RETURNING id
       )
       INSERT INTO attachments (message_id, name, type, size, content_id, data)
       SELECT m.id, f->>'name', f->>'type', (f->>'size')::int, f->>'contentId', decode(f->>'data', 'base64')
       FROM m, jsonb_array_elements($15::text::jsonb) f`
        // Say what each value is: some are only used inside expressions.
        .replace(/\$(\d+)(?!\d|::)/g, (_, n: string) =>
          `$${n}::${n === '2' ? 'uuid' : n === '3' || n === '14' ? 'boolean' : 'text'}`,
        ),
      [
        randomUUID(), id, m.outgoing, m.fromName, m.fromAddr, m.replyTo ?? null, m.toAddrs,
        m.ccAddrs ?? '', m.subject, m.text, m.html ?? null, m.messageId, m.refs.join(' '),
        m.suspicious ?? false, JSON.stringify(m.files), m.address, who, oneLine(splitQuoted(m.text).fresh).slice(0, 160),
      ],
    );
    return id;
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
  archive: `folder = 'archive', unread = false`,
  inbox: `folder = 'inbox'`,
  trash: `folder = 'trash', unread = false`,
};
export type Change = keyof typeof CHANGES;
export const isChange = (c: unknown): c is Change => typeof c === 'string' && Object.hasOwn(CHANGES, c);

export async function changeThread(id: string, change: Change): Promise<void> {
  await query(`UPDATE threads SET ${CHANGES[change]} WHERE id = $1`, [id]);
}

/** For good. Only from the trash. */
export async function deleteThread(id: string): Promise<void> {
  await query(`DELETE FROM threads WHERE id = $1 AND folder = 'trash'`, [id]);
}
