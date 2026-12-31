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
  /** Where your photo is, if you added one. */
  photo: string | null;
  prefs: Prefs;
  /** When Cloudflare's timer last called, which is what sends scheduled mail while the app is closed. */
  lastTick: number | null;
};

type Row = {
  name: string | null; addresses: string | null; account_id: string | null;
  token: string | null; inbound_hash: string | null; logo_version: string | null; photo_version: string | null;
  prefs: Partial<Prefs> | null; tick: number | null;
};

const PREFS: Prefs = {
  undo: 10, theme: 'system', density: 'comfortable', shortcuts: true, replyAll: false, next: false, tabs: false, pictures: true, spamCheck: true, askedInstall: false, signatures: {},
  vacation: { on: false, start: null, end: null, subject: '', html: '', knownOnly: false },
};

const SAMPLE = { name: 'Sam Rivera', addresses: 'sales@example.com,contact@example.com' };

/** Asked for many times per page, looked up once. */
export const getSettings = cache(async (): Promise<Settings> => {
  const [row] = await query<Row>(
    `SELECT name, addresses, account_id, token, inbound_hash, logo_version, photo_version, prefs,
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
    photo: row?.photo_version ? `/photo?v=${row.photo_version}` : null,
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

export type Picture = 'logo' | 'photo';

export async function getPicture(which: Picture): Promise<{ data: Buffer; type: string; version: string } | null> {
  const [row] = await query<{ data: string; type: string; version: string }>(
    `SELECT encode(${which}, 'base64') AS data, ${which}_type AS type, ${which}_version AS version FROM settings WHERE ${which} IS NOT NULL`,
  );
  return row ? { ...row, data: Buffer.from(row.data, 'base64') } : null;
}

/** Null goes back to OpenPorch's logo, or to your initials. */
export async function savePicture(which: Picture, picture: { data: Uint8Array; type: string } | null) {
  await query(
    `INSERT INTO settings (id, ${which}, ${which}_type, ${which}_version) VALUES (1, decode($1, 'base64'), $2, $3)
     ON CONFLICT (id) DO UPDATE SET ${which} = excluded.${which}, ${which}_type = excluded.${which}_type, ${which}_version = excluded.${which}_version`,
    picture ? [Buffer.from(picture.data).toString('base64'), picture.type, sha256(picture.data).slice(0, 12)] : [null, null, null],
  );
}

/** Sends one of them. Its address changes with the picture, so a browser can keep it for good. */
export async function showPicture(which: Picture, request: Request): Promise<Response> {
  const picture = await getPicture(which);
  if (!picture) return new Response('Not found', { status: 404 });
  const current = new URL(request.url).searchParams.get('v') === picture.version;
  return new Response(new Uint8Array(picture.data), {
    headers: {
      'Content-Type': picture.type,
      // An SVG opened on its own could otherwise run code here.
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
      'Cache-Control': current ? `${which === 'logo' ? 'public' : 'private'}, max-age=31536000, immutable` : 'no-cache',
    },
  });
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
