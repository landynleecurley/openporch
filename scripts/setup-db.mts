import { neon } from '@neondatabase/serverless';
import { SCHEMA } from '../lib/schema.ts';

if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
const sql = neon(process.env.DATABASE_URL);
for (const statement of SCHEMA) await sql.query(statement);
console.log('Database ready.');
