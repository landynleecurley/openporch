import 'server-only';
import { neon } from '@neondatabase/serverless';
import type { PGlite } from '@electric-sql/pglite';
import { SCHEMA } from './schema';
import { DEMO } from './config';

/*
 * Neon when DATABASE_URL is set. Otherwise Postgres running inside this
 * process: in memory for the demo, in .data for local development.
 */

const store = globalThis as unknown as { localDb?: Promise<PGlite> };

async function openLocal(): Promise<PGlite> {
  const { PGlite } = await import('@electric-sql/pglite');
  const db = DEMO ? new PGlite() : new PGlite('.data');
  for (const statement of SCHEMA) await db.exec(statement);
  if (DEMO) {
    const { SAMPLE_SQL } = await import('./sample');
    await db.exec(SAMPLE_SQL);
  }
  return db;
}

export async function query<T>(text: string, params: unknown[] = []): Promise<T[]> {
  const url = process.env.DATABASE_URL;
  if (url && !DEMO) return (await neon(url).query(text, params)) as T[];
  if (process.env.VERCEL && !DEMO) throw new Error('DATABASE_URL is not set');
  store.localDb ??= openLocal();
  return (await (await store.localDb).query<T>(text, params)).rows;
}
