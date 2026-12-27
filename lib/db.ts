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

/** Makes the tables in a database that is still empty. */
export async function makeTables(): Promise<void> {
  for (const statement of SCHEMA) await query(statement);
}

export async function query<T>(text: string, params: unknown[] = []): Promise<T[]> {
  if (DEMO) return queryDemo<T>(text, params);
  const url = process.env.DATABASE_URL;
  if (url) return (await neon(url).query(text, params)) as T[];
  if (!hasDatabase()) throw new Error('DATABASE_URL is not set');
  store.localDb ??= openLocal();
  return (await (await store.localDb).query<T>(text, params)).rows;
}
