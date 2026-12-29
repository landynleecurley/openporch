import 'server-only';
import { neon } from '@neondatabase/serverless';
import type { PGlite } from '@electric-sql/pglite';
import { cookies } from 'next/headers';
import { SCHEMA } from './schema';

/*
 * The demo's database, where every visitor gets a mailbox of their own, so
 * nobody sees what someone else typed. It is in this process's memory, or in
 * DEMO_DATABASE_URL when that is set. It never looks at DATABASE_URL, which is
 * where real mail would be.
 */

export const VISITOR = 'demo_visitor';
/** Mailboxes are deleted after a day, or sooner when there are more than this. */
const MOST = 100;
/** Above this, the biggest mailbox goes too. Neon's free plan stops at 512 MB. */
const MOST_BYTES = 300_000_000;
const DAY = 86_400;
/** How many each new visitor clears, oldest first. Postgres refuses to delete a whole day's worth in one go. */
const AT_ONCE = 5;

const seconds = (at: number) => Math.floor(at / 1000).toString(16).padStart(8, '0');
/** Starts with the time, so older ones sort first. */
export const newVisitor = () => seconds(Date.now()) + Buffer.from(crypto.getRandomValues(new Uint8Array(12))).toString('hex');

/** Which mailbox is this visitor's, or null before they've started. */
export async function visitor(): Promise<string | null> {
  const id = (await cookies()).get(VISITOR)?.value ?? '';
  return /^[0-9a-f]{32}$/.test(id) ? `v_${id}` : null;
}

type Statement = [text: string, params?: unknown[]];
const store = globalThis as unknown as { demo?: Promise<PGlite> };

/** Runs them in one transaction and returns what the last one found. */
async function run(statements: Statement[]): Promise<unknown[]> {
  const url = process.env.DEMO_DATABASE_URL;
  if (url) {
    const sql = neon(url);
    return (await sql.transaction(statements.map(([text, params]) => sql.query(text, params)))).at(-1) as unknown[];
  }
  if (process.env.VERCEL) throw new Error('DEMO_DATABASE_URL is not set');
  const db = await (store.demo ??= import('@electric-sql/pglite').then((m) => new m.PGlite()));
  return db.transaction(async (tx) => {
    let rows: unknown[] = [];
    for (const [text, params] of statements) ({ rows } = await tx.query(text, params));
    return rows;
  });
}

const filling = new Map<string, Promise<void>>();
/** A page asks for several things at once. The first one makes the mailbox and the others wait, so the database isn't sent all of it many times over. */
function fillOnce(name: string): Promise<void> {
  const made = filling.get(name) ?? fill(name).finally(() => filling.delete(name));
  filling.set(name, made);
  return made;
}

/** Everything in one statement, which is all a request to Neon can carry. */
async function fill(name: string) {
  const { SAMPLE_SQL } = await import('./sample');
  await run([[`DO $demo$
    DECLARE gone text;
    BEGIN
      -- Another copy of the app may be making the same mailbox.
      -- The table is read because to_regnamespace() can miss what another connection just made.
      PERFORM pg_advisory_xact_lock(1);
      IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = '${name}') THEN
        -- Made by an older version of the app, which may have had fewer columns.
        SET LOCAL search_path TO ${name};
        ${SCHEMA.join(';\n')};
        RETURN;
      END IF;
      FOR gone IN
        SELECT nspname FROM (
          SELECT n.nspname, row_number() OVER (ORDER BY n.nspname DESC) AS newest,
            row_number() OVER (ORDER BY (SELECT sum(pg_total_relation_size(c.oid)) FROM pg_class c WHERE c.relnamespace = n.oid AND c.relkind = 'r') DESC NULLS LAST) AS biggest
          FROM pg_namespace n WHERE n.nspname ~ '^v_[0-9a-f]{32}$'
        ) mailboxes
        WHERE newest >= ${MOST} OR nspname < 'v_${seconds(Date.now() - DAY * 1000)}'
          OR (biggest = 1 AND pg_database_size(current_database()) > ${MOST_BYTES})
        ORDER BY nspname LIMIT ${AT_ONCE}
      LOOP EXECUTE format('DROP SCHEMA %I CASCADE', gone); END LOOP;
      CREATE SCHEMA ${name};
      SET LOCAL search_path TO ${name};
      ${SCHEMA.join(';\n')};
      ${SAMPLE_SQL}
    END $demo$`]]);
}

export async function queryDemo<T>(text: string, params: unknown[]): Promise<T[]> {
  const name = await visitor();
  if (!name) throw new Error('The demo has not been started');
  // Only their own tables can be seen from here.
  const ask = () => run([[`SET LOCAL search_path TO ${name}`], [text, params]]) as Promise<T[]>;
  try {
    return await ask();
  } catch (err) {
    // No such table or column: they're new, their mailbox was cleared, or the app was updated since.
    if (!['42P01', '42703'].includes((err as { code?: string }).code ?? '')) throw err;
    await fillOnce(name);
    return ask();
  }
}
