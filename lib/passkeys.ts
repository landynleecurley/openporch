import 'server-only';
import {
  type AuthenticationResponseJSON, type PublicKeyCredentialCreationOptionsJSON, type PublicKeyCredentialRequestOptionsJSON, type RegistrationResponseJSON,
  generateAuthenticationOptions, generateRegistrationOptions, verifyAuthenticationResponse, verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { COSEALG } from '@simplewebauthn/server/helpers';
import { headers } from 'next/headers';
import { mySession, openSession, prove } from './auth';
import { APP_NAME } from './brand';
import { DEMO } from './config';
import { query } from './db';
import { getSettings } from './settings';
import { deviceName } from './text';

/*
 * Signing in with your fingerprint, face or screen lock. One passkey is as good
 * as the password and the code together: only your device has it, and the device
 * checks that it's you. The password and code still work when it doesn't.
 */

export type Passkey = { id: string; name: string; since: number; used: number | null; /** The address it works on, when that isn't this one. */ elsewhere: string | null };

/** The site a browser is on, such as "https://mail.example.com". Next.js has already refused actions from other sites. */
async function site(): Promise<{ origin: string; rpID: string }> {
  const origin = (await headers()).get('origin') ?? '';
  return { origin, rpID: new URL(origin).hostname };
}

/** What the address bar says, such as "mail.example.com". A passkey only works on the site it was made on. */
async function host(): Promise<string> {
  const h = await headers();
  return (h.get('x-forwarded-host')?.split(',')[0] ?? h.get('host') ?? '').trim();
}

/** What every device can sign with. The newer kinds still depend on which Node.js this runs on. */
const KINDS = { supportedAlgorithmIDs: [COSEALG.ES256, COSEALG.EdDSA, COSEALG.RS256] };

const HOST = "split_part(origin, '://', 2)";

/** Whether to offer one on the sign-in page. */
export const hasPasskey = async () => (await query(`SELECT 1 FROM passkeys WHERE ${HOST} = $1 LIMIT 1`, [await host()])).length > 0;

export const getPasskeys = async () => query<Passkey>(
  `SELECT id, name, (extract(epoch FROM created_at) * 1000)::float8 AS since, (extract(epoch FROM used_at) * 1000)::float8 AS used,
          nullif(${HOST}, $1) AS elsewhere
   FROM passkeys ORDER BY created_at`,
  [await host()],
);

export const removePasskey = (id: string) => query('DELETE FROM passkeys WHERE id = $1', [id]);

/** Remembers what a device was asked to sign. When adding one, `session` is who asked. */
const remember = async (challenge: string, session = '') => {
  await query('DELETE FROM passkey_challenges WHERE expires_at < now()');
  await query(`INSERT INTO passkey_challenges (challenge, session, expires_at) VALUES ($1, $2, now() + interval '5 minutes')`, [challenge, session]);
};

/** Finds that again, once. An answer that was used before is refused. */
async function recall(answer: { response: { clientDataJSON: string } }, session = ''): Promise<string> {
  const { challenge } = JSON.parse(Buffer.from(String(answer.response.clientDataJSON), 'base64url').toString()) as { challenge: unknown };
  const [row] = await query<{ challenge: string }>(
    'DELETE FROM passkey_challenges WHERE challenge = $1 AND session = $2 AND expires_at > now() RETURNING challenge',
    [String(challenge), session],
  );
  if (!row) throw new Error('Too late, or used before');
  return row.challenge;
}

/** What to ask a device for. It isn't told which passkeys there are, so strangers don't learn it either. */
export async function askForPasskey(): Promise<PublicKeyCredentialRequestOptionsJSON> {
  if (DEMO) throw new Error('The demo has no sign-in');
  const options = await generateAuthenticationOptions({ rpID: (await site()).rpID, userVerification: 'required', timeout: 120_000 });
  await remember(options.challenge);
  return options;
}

type Row = { id: string; key: string; counter: number; origin: string };

export async function signInWithPasskey(answer: AuthenticationResponseJSON): Promise<string | null> {
  if (DEMO) return 'The demo has no sign-in.';
  const [saved] = await query<Row>('SELECT id, public_key AS key, counter::float8 AS counter, origin FROM passkeys WHERE id = $1', [String(answer?.id)]);
  if (!saved) return 'That passkey was removed from this mailbox.';
  try {
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response: answer,
      expectedChallenge: await recall(answer),
      expectedOrigin: saved.origin,
      expectedRPID: new URL(saved.origin).hostname,
      credential: { id: saved.id, publicKey: new Uint8Array(Buffer.from(saved.key, 'base64url')), counter: saved.counter },
      requireUserVerification: true,
    });
    if (!verified) throw new Error('Not verified');
    await query('UPDATE passkeys SET counter = $2, used_at = now() WHERE id = $1', [saved.id, authenticationInfo.newCounter]);
  } catch (err) {
    console.error('A passkey was refused:', (err as Error).message);
    return "The passkey didn't work.";
  }
  await openSession();
  return null;
}

/** The first half of adding one. It asks for the password and a code, so nobody can add theirs on a device you left open. */
export async function startPasskey(password: string, code: string): Promise<{ error: string } | PublicKeyCredentialCreationOptionsJSON> {
  if (DEMO) return { error: 'The demo has no sign-in.' };
  const known = await prove(password, code);
  if ('error' in known) return known;
  const [{ origin, rpID }, { addresses }] = await Promise.all([site(), getSettings()]);
  const options = await generateRegistrationOptions({
    rpName: APP_NAME,
    rpID,
    userName: addresses[0] ?? APP_NAME,
    // Always the same, so a password manager replaces an old one instead of keeping both.
    userID: new TextEncoder().encode('owner'),
    timeout: 120_000,
    excludeCredentials: await query<{ id: string }>('SELECT id FROM passkeys WHERE origin = $1', [origin]),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    ...KINDS,
  });
  await remember(options.challenge, await mySession());
  return options;
}

/** The second half, with what the device made. */
export async function addPasskey(answer: RegistrationResponseJSON): Promise<string | null> {
  if (DEMO) return 'The demo has no sign-in.';
  try {
    const { origin, rpID } = await site();
    const { verified, registrationInfo } = await verifyRegistrationResponse({
      response: answer, expectedChallenge: await recall(answer, await mySession()), expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true, ...KINDS,
    });
    if (!verified) throw new Error('Not verified');
    const { id, publicKey, counter } = registrationInfo.credential;
    await query(
      'INSERT INTO passkeys (id, public_key, counter, origin, name) VALUES ($1, $2, $3, $4, $5)',
      [id, Buffer.from(publicKey).toString('base64url'), counter, origin, deviceName((await headers()).get('user-agent') ?? '')],
    );
    return null;
  } catch (err) {
    console.error('A new passkey was refused:', (err as Error).message);
    return "The passkey couldn't be saved. Close this and try again.";
  }
}
