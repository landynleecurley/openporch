'use server';

import encodeQR from 'qr';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FormState } from '@/app/actions';
import { checkClaim, claim, requireUser } from '@/lib/auth';
import { APP_NAME } from '@/lib/brand';
import { DEMO } from '@/lib/config';
import { newTotpSecret, totpLink } from '@/lib/credentials';
import { readCloudflare, readYou } from '@/lib/forms';
import { saveMessage } from '@/lib/mailbox';
import { send } from '@/lib/send';
import { getSettings, saveSettings } from '@/lib/settings';
import { EMAIL_RE, domainOf } from '@/lib/text';

export type Code = { secret: string; link: string; qr: string };

/** The first screen of a new copy. Someone who has its key gets a code to scan. */
export async function unlockAction(key: string): Promise<{ error: string } | Code> {
  const allowed = await checkClaim(String(key).slice(0, 500));
  if ('error' in allowed) return allowed;
  const secret = newTotpSecret();
  const link = totpLink(secret, APP_NAME);
  // Drawn here, so the secret goes nowhere else.
  return { secret, link, qr: `data:image/svg+xml,${encodeURIComponent(encodeQR(link, 'svg', { ecc: 'low', border: 2 }))}` };
}

export async function claimAction(_: FormState, form: FormData): Promise<FormState> {
  const text = (name: string) => String(form.get(name) ?? '').slice(0, 500);
  const error = await claim(text('key'), text('password'), text('secret'), text('code'));
  if (error) return { error };
  redirect('/setup');
}

export async function saveYouAction(form: FormData): Promise<FormState> {
  await requireUser();
  const you = readYou(form);
  if ('error' in you) return you;
  const { accountId, addresses } = await getSettings();
  await saveSettings({ ...you, accountId });
  revalidatePath('/', 'layout');
  // Someone who adds a second domain wants to set that one up next.
  const before = new Set(addresses.map(domainOf));
  const added = you.addresses.map(domainOf).find((d) => !before.has(d)) ?? domainOf(you.addresses[0]);
  redirect(`/setup?domain=${encodeURIComponent(added)}`);
}

export type TestResult = { error: string } | { sentTo: string } | null;

/** Saves what sending needs, then proves it works with a real email. */
export async function testSendingAction(_: TestResult, form: FormData): Promise<TestResult> {
  await requireUser();
  if (DEMO) return { error: 'The demo sends nothing.' };
  const cloudflare = readCloudflare(form);
  if ('error' in cloudflare) return cloudflare;
  const to = String(form.get('to') ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(to)) return { error: 'Write the address the test should go to.' };
  const { name, addresses, token } = await getSettings();
  const from = addresses.find((a) => domainOf(a) === form.get('domain')) ?? addresses[0];
  if (!from) return { error: 'Add an address first.' };
  if (!cloudflare.accountId) return { error: 'Add your Cloudflare account ID.' };
  if (!cloudflare.token && !token) return { error: 'Paste the email token.' };
  await saveSettings({ name, addresses, ...cloudflare });

  const email = {
    subject: `Test from ${APP_NAME}`,
    text: `This came from ${from} through ${APP_NAME}, so sending works.\n\nReplies to it won't reach ${APP_NAME} until you finish the setup.`,
    refs: [], files: [],
  };
  // Read again: the token just changed.
  const result = await send({ from, to: [to], ...email });
  if (!result.ok) return { error: result.error };
  await saveMessage({
    ...email, outgoing: true, address: from, fromName: '', fromAddr: from, toAddrs: to, messageId: result.messageId,
    undelivered: result.refused.join(', '),
  });
  revalidatePath('/', 'layout');
  return { sentTo: to };
}
