import 'server-only';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { cache } from 'react';
import { DEMO } from './config';
import { seal, unseal } from './credentials';
import { query } from './db';
import { parseRecipients } from './text';
import type { Prefs } from './types';

/*
 * What someone running OpenPorch chooses for their own domain. Anything not
 * saved from the Settings page falls back to the environment variables.
 */
export type Settings = {
  /** Shown to the people you email. */
  name: string;
  /** Every address this app sends and receives as. The first is the default. */
  addresses: string[];
  accountId: string;
  /** Cloudflare's email token. Never goes to the browser. */
  token: string;
  /** A token was saved, but SETTINGS_KEY has changed since. */
  tokenLost: boolean;
  /** The receiving key's hash, when one was made on the Settings page. */
  inboundHash: string | null;
  /** Where your own logo is, if you added one. */
  logo: string | null;
  prefs: Prefs;
  /** When Cloudflare's timer last called, which is what sends scheduled mail while the app is closed. */
  lastTick: number | null;
};

type Row = {
  name: string | null; addresses: string | null; account_id: string | null;
  token: string | null; inbound_hash: string | null; logo_version: string | null;
  prefs: Partial<Prefs> | null; tick: number | null;
};

const PREFS: Prefs = {
  undo: 10, theme: 'system', density: 'comfortable', shortcuts: true, replyAll: false, next: false, tabs: false, pictures: true, askedInstall: false, signatures: {},
  vacation: { on: false, start: null, end: null, subject: '', html: '', knownOnly: false },
};

const SAMPLE = { name: 'Sam Rivera', addresses: 'sales@example.com,contact@example.com' };

/** Asked for many times per page, looked up once. */
export const getSettings = cache(async (): Promise<Settings> => {
  const [row] = await query<Row>(
    `SELECT name, addresses, account_id, token, inbound_hash, logo_version, prefs,
            (extract(epoch FROM last_tick) * 1000)::float8 AS tick FROM settings`,
  );
  const env: Record<string, string | undefined> = DEMO ? {} : process.env;
  const saved = row?.token ? unseal(row.token, process.env.SETTINGS_KEY ?? '') : null;
  return {
    name: row?.name ?? (DEMO ? SAMPLE.name : env.MAIL_NAME ?? ''),
    addresses: parseRecipients(
      (row?.addresses ?? (DEMO ? SAMPLE.addresses : env.MAIL_ADDRESSES ?? '')).toLowerCase(),
    ).ok,
    accountId: row?.account_id || env.CLOUDFLARE_ACCOUNT_ID || '',
    token: saved ?? env.CLOUDFLARE_EMAIL_TOKEN ?? '',
    tokenLost: !!row?.token && saved === null,
    inboundHash: row?.inbound_hash ?? null,
    logo: row?.logo_version ? `/logo?v=${row.logo_version}` : null,
    prefs: { ...PREFS, ...row?.prefs },
    lastTick: row?.tick ?? null,
  };
});

export async function saveSettings(s: { name: string; addresses: string[]; accountId: string; token?: string }) {
  await query(
    `INSERT INTO settings (id, name, addresses, account_id, token) VALUES (1, $1, $2, $3, $4)
     ON CONFLICT (id) DO UPDATE SET name = excluded.name, addresses = excluded.addresses,
       account_id = excluded.account_id, token = coalesce(excluded.token, settings.token)`,
    [s.name, s.addresses.join(','), s.accountId, s.token ? seal(s.token, process.env.SETTINGS_KEY!) : null],
  );
}

/** Changes only what it's given. */
export const savePrefs = (prefs: Partial<Prefs>) =>
  query(
    `INSERT INTO settings (id, prefs) VALUES (1, $1::text::jsonb)
     ON CONFLICT (id) DO UPDATE SET prefs = coalesce(settings.prefs, '{}') || excluded.prefs`,
    [JSON.stringify(prefs)],
  );

export const saveTick = () =>
  query('INSERT INTO settings (id, last_tick) VALUES (1, now()) ON CONFLICT (id) DO UPDATE SET last_tick = now()');

const sha256 = (s: string | Uint8Array) => createHash('sha256').update(s).digest('hex');

export async function getLogo(): Promise<{ data: Buffer; type: string; version: string } | null> {
  const [row] = await query<{ data: string; type: string; version: string }>(
    `SELECT encode(logo, 'base64') AS data, logo_type AS type, logo_version AS version FROM settings WHERE logo IS NOT NULL`,
  );
  return row ? { ...row, data: Buffer.from(row.data, 'base64') } : null;
}

/** Null goes back to OpenPorch's logo. */
export async function saveLogo(logo: { data: Uint8Array; type: string } | null) {
  await query(
    `INSERT INTO settings (id, logo, logo_type, logo_version) VALUES (1, decode($1, 'base64'), $2, $3)
     ON CONFLICT (id) DO UPDATE SET logo = excluded.logo, logo_type = excluded.logo_type, logo_version = excluded.logo_version`,
    logo ? [Buffer.from(logo.data).toString('base64'), logo.type, sha256(logo.data).slice(0, 12)] : [null, null, null],
  );
}

/** Makes the key Cloudflare proves itself with. Only its hash is kept, so it's shown once. */
export async function newInboundKey(): Promise<string> {
  const key = randomBytes(32).toString('base64url');
  await query(
    `INSERT INTO settings (id, inbound_hash) VALUES (1, $1)
     ON CONFLICT (id) DO UPDATE SET inbound_hash = excluded.inbound_hash`,
    [sha256(key)],
  );
  return key;
}

/** The hash a delivery's key has to match, or null when receiving isn't set up. */
export function inboundHash(settings: Settings): string | null {
  const env = process.env.INBOUND_EMAIL_SECRET;
  return settings.inboundHash ?? (env ? sha256(env) : null);
}

/** Whether a request has the key that only our own Cloudflare Worker knows. */
export function fromCloudflare(request: Request, settings: Settings): boolean {
  const wanted = inboundHash(settings);
  if (!wanted || DEMO) return false;
  const key = (request.headers.get('authorization') ?? '').replace(/^Bearer /, '');
  return timingSafeEqual(createHash('sha256').update(key).digest(), Buffer.from(wanted, 'hex'));
}
