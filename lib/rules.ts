import 'server-only';
import { cache } from 'react';
import { query } from './db';
import { parseSearch, searchSql } from './search';
import type { Incoming } from './spam';
import { EMAIL_RE } from './text';
import type { Color, Filter, FilterActions, Label, Template } from './types';

/* Labels, filters and templates: small lists you make yourself. */

export const filterSql = (search: string, add: (value: unknown) => string) => searchSql(parseSearch(search), add);

export const getLabels = cache(() => query<Label>('SELECT id, name, color FROM labels ORDER BY lower(name)'));

/** Null when another label has that name. */
export async function saveLabel(id: string | null, name: string, color: Color): Promise<string | null> {
  try {
    const [row] = id
      ? await query<{ id: string }>('UPDATE labels SET name = $2, color = $3 WHERE id = $1 RETURNING id', [id, name, color])
      : await query<{ id: string }>('INSERT INTO labels (name, color) VALUES ($1, $2) RETURNING id', [name, color]);
    return row?.id ?? null;
  } catch (err) {
    if ((err as { code?: string }).code === '23505') return null;
    throw err;
  }
}

/** The mail stays. Filters that only added this label go with it. */
export async function deleteLabel(id: string): Promise<void> {
  await query('DELETE FROM labels WHERE id = $1', [id]);
  await query(`UPDATE filters SET actions = actions - 'label' WHERE actions->>'label' = $1`, [id]);
  await query(`DELETE FROM filters WHERE actions = '{}'::jsonb`);
}

export const labelThreads = (ids: string[], label: string, on: boolean) =>
  on
    ? query(
        `INSERT INTO thread_labels (thread_id, label_id)
         SELECT t.id, l.id FROM threads t, labels l WHERE t.id = ANY($1::uuid[]) AND l.id = $2 ON CONFLICT DO NOTHING`,
        [ids, label],
      )
    : query('DELETE FROM thread_labels WHERE thread_id = ANY($1::uuid[]) AND label_id = $2', [ids, label]);

export const getFilters = () => query<Filter>('SELECT id, query, actions FROM filters ORDER BY created_at');
export const saveFilter = (id: string | null, search: string, actions: FilterActions) =>
  id
    ? query('UPDATE filters SET query = $2, actions = $3::text::jsonb WHERE id = $1', [id, search, JSON.stringify(actions)])
    : query('INSERT INTO filters (query, actions) VALUES ($1, $2::text::jsonb)', [search, JSON.stringify(actions)]);
export const deleteFilter = (id: string) => query('DELETE FROM filters WHERE id = $1', [id]);

const sendersIn = async (table: 'spam_senders' | 'good_senders') =>
  (await query<{ address: string }>(`SELECT address FROM ${table} ORDER BY address LIMIT 500`)).map((r) => r.address);
export const getSpamSenders = () => sendersIn('spam_senders');
export const getGoodSenders = () => sendersIn('good_senders');
export const allowSender = (address: string) => query('DELETE FROM spam_senders WHERE address = $1', [address.toLowerCase()]);
export async function blockSender(address: string): Promise<void> {
  await query('INSERT INTO spam_senders VALUES ($1) ON CONFLICT DO NOTHING', [address.toLowerCase()]);
  await distrustSenders([address]);
}
/** Their mail never goes to Spam by itself again, and what's here loses its warning. One about a faked address stays, since anyone could be faking it. */
export async function trustSenders(addresses: string[]): Promise<void> {
  const good = addresses.filter((a) => EMAIL_RE.test(a)).map((a) => a.toLowerCase());
  await query('INSERT INTO good_senders SELECT unnest($1::text[]) ON CONFLICT DO NOTHING', [good]);
  await query(`UPDATE messages SET suspicious = false WHERE suspicious AND lower(from_addr) = ANY($1::text[]) AND signs <> '' AND signs NOT LIKE '%forged%'`, [good]);
}
/** Puts the warnings back too. */
export async function distrustSenders(addresses: string[]): Promise<void> {
  const all = addresses.map((a) => a.toLowerCase());
  await query('DELETE FROM good_senders WHERE address = ANY($1::text[])', [all]);
  await query(`UPDATE messages SET suspicious = true WHERE NOT suspicious AND signs <> '' AND lower(from_addr) = ANY($1::text[])`, [all]);
}

/** Whether an email of ours went to $1. */
export const WROTE_TO = `SELECT 1 FROM messages WHERE outgoing AND $1 = ANY(regexp_split_to_array(lower(to_addrs || ',' || cc_addrs || ',' || bcc_addrs), '[,[:space:]]+'))`;

/** How well you know who sent an email. `refs` are the emails it answers. */
export async function howKnown(address: string, refs: string[]): Promise<Incoming['knows']> {
  const [row] = await query<{ well: boolean; seen: boolean }>(
    `SELECT EXISTS (${WROTE_TO}) OR EXISTS (SELECT 1 FROM good_senders WHERE address = $1)
              OR EXISTS (SELECT 1 FROM messages WHERE outgoing AND message_id = ANY($2::text[])) AS well,
            EXISTS (SELECT 1 FROM messages m JOIN threads t ON t.id = m.thread_id
              WHERE NOT m.outgoing AND lower(m.from_addr) = $1 AND t.folder NOT IN ('spam', 'trash')) AS seen`,
    [address.toLowerCase(), refs],
  );
  return row.well ? 'well' : row.seen ? 'seen' : 'new';
}

export const getTemplates = () => query<Template>('SELECT id, name, subject, html FROM templates ORDER BY lower(name)');
export const saveTemplate = (id: string | null, name: string, subject: string, html: string) =>
  id
    ? query('UPDATE templates SET name = $2, subject = $3, html = $4 WHERE id = $1', [id, name, subject, html])
    : query('INSERT INTO templates (name, subject, html) VALUES ($1, $2, $3)', [name, subject, html]);
export const deleteTemplate = (id: string) => query('DELETE FROM templates WHERE id = $1', [id]);

/** People you've had mail with, the ones you write to most first. */
export function findContacts(typed: string): Promise<{ address: string; name: string }[]> {
  const like = `%${typed.replace(/[\\%_]/g, '\\$&')}%`;
  return query(
    `SELECT address, max(name) AS name FROM (
       SELECT lower(m.from_addr) AS address, m.from_name AS name, 1 AS weight FROM messages m
         JOIN threads t ON t.id = m.thread_id WHERE NOT m.outgoing AND t.folder NOT IN ('spam', 'trash')
       UNION ALL
       SELECT lower(trim(a)), '', 5 FROM messages m, regexp_split_to_table(m.to_addrs || ',' || m.cc_addrs || ',' || m.bcc_addrs, ',') a
         WHERE m.outgoing
     ) c WHERE address LIKE '%@%' GROUP BY address
     HAVING address ILIKE $1 OR max(name) ILIKE $1
     ORDER BY sum(weight) DESC, address LIMIT 6`,
    [like],
  );
}
