import 'server-only';
import { neon } from '@neondatabase/serverless';
import type { PGlite } from '@electric-sql/pglite';
import { DEMO } from './config';
import { queryDemo } from './demo';
import { SCHEMA } from './schema';

/*
 * Neon when DATABASE_URL is set. Otherwise Postgres running inside this
 * process, kept in .data. The demo has a database of its own.
 */

const store = globalThis as unknown as { localDb?: Promise<PGlite> };

async function openLocal(): Promise<PGlite> {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = new PGlite('.data');
  for (const statement of SCHEMA) await db.exec(statement);
  return db;
}

/** Vercel has no disk to keep the local file on, so there it needs a real database. */
export const hasDatabase = () => DEMO || !!process.env.DATABASE_URL || !process.env.VERCEL;

let updating: Promise<unknown> | undefined;
/** Adds whatever is missing, in one go. The lock is for when two visitors get here at once. */
const update = () => (updating ??= ask(`DO $update$ BEGIN PERFORM pg_advisory_xact_lock(1); ${SCHEMA.join(';\n')}; END $update$`)
  .catch((err) => { updating = undefined; throw err; }));

export async function query<T>(text: string, params: unknown[] = []): Promise<T[]> {
  if (DEMO) return queryDemo<T>(text, params);
  try {
    return await ask<T>(text, params);
  } catch (err) {
    // No such table or column: the database is new, or older than this version of the app.
    if (!['42P01', '42703'].includes((err as { code?: string }).code ?? '')) throw err;
    await update();
    return ask<T>(text, params);
  }
}

async function ask<T>(text: string, params: unknown[] = []): Promise<T[]> {
  const url = process.env.DATABASE_URL;
  if (url) return (await neon(url).query(text, params)) as T[];
  if (!hasDatabase()) throw new Error('DATABASE_URL is not set');
  store.localDb ??= openLocal();
  return (await (await store.localDb).query<T>(text, params)).rows;
}
