'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser, signIn, signOut } from '@/lib/auth';
import { DEMO } from '@/lib/config';
import { changeThread, deleteThread, getThread, isChange, isId, saveMessage } from '@/lib/mailbox';
import { send } from '@/lib/send';
import { getSettings, newInboundKey, saveLogo, saveSettings } from '@/lib/settings';
import { MAX_FILES_BYTES, MAX_LOGO_BYTES, clean, logoType, oneLine, parseRecipients, replySubject } from '@/lib/text';

export type FormState = { error: string } | null;
export type SendResult =
  | { error: string }
  /** `thread` is where it was saved. `warning` replaces `sent` when some of it failed. */
  | { error?: undefined; sent: string; thread?: string; warning?: string };

export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const error = await signIn(
    String(form.get('password') ?? '').slice(0, 500),
    String(form.get('code') ?? '').slice(0, 20),
  );
  if (error) return { error };
  redirect('/inbox');
}

export async function signOutAction() {
  await signOut();
  redirect('/login');
}

export async function saveSettingsAction(form: FormData): Promise<FormState> {
  await requireUser();
  const { ok, bad } = parseRecipients(String(form.get('addresses') ?? '').toLowerCase());
  if (bad.length > 0) return { error: `"${bad[0]}" isn't an email address.` };
  if (ok.length === 0) return { error: 'Add at least one address.' };
  if (ok.length > 50) return { error: 'That is more than 50 addresses.' };
  const accountId = String(form.get('accountId') ?? '').trim().toLowerCase();
  if (accountId && !/^[0-9a-f]{32}$/.test(accountId)) {
    return { error: 'A Cloudflare account ID is 32 letters and numbers. Copy it from your Cloudflare dashboard.' };
  }
  const token = DEMO ? '' : String(form.get('token') ?? '').trim();
  if (token && !process.env.SETTINGS_KEY) return { error: 'Set SETTINGS_KEY before saving a token here.' };
  if (/[^\x21-\x7e]/.test(token) || token.length > 400) return { error: "That doesn't look like a Cloudflare token." };
  // A picture replaces the logo, "remove" clears it, and nothing leaves it alone.
  const logo = form.get('logo');
  let picture: { data: Uint8Array; type: string } | null = null;
  if (logo instanceof File) {
    if (logo.size > MAX_LOGO_BYTES) return { error: 'Logos can be up to 500 KB.' };
    const data = new Uint8Array(await logo.arrayBuffer());
    const type = logoType(data);
    if (!type) return { error: 'The logo has to be a PNG, JPG, WebP or SVG picture.' };
    picture = { data, type };
  }
  await saveSettings({
    name: oneLine(clean(String(form.get('name') ?? ''))).slice(0, 100), addresses: ok, accountId, token,
  });
  if (picture || logo === 'remove') await saveLogo(picture);
  revalidatePath('/', 'layout');
  return null;
}

export async function newInboundKeyAction(): Promise<string> {
  await requireUser();
  return newInboundKey();
}

export async function changeThreadAction(id: string, change: string) {
  await requireUser();
  if (!isId(id) || !isChange(change)) return;
  await changeThread(id, change);
  revalidatePath('/', 'layout');
}

export async function deleteThreadAction(id: string) {
  await requireUser();
  if (!isId(id)) return;
  await deleteThread(id);
  revalidatePath('/', 'layout');
  redirect('/trash');
}

/** A new email, or a reply when `threadId` is set. */
export async function sendAction(threadId: string | null, form: FormData): Promise<SendResult> {
  await requireUser();
  const from = String(form.get('from') ?? '').toLowerCase();
  if (!(await getSettings()).addresses.includes(from)) return { error: 'Choose which address to send from.' };

  const { ok: to, bad } = parseRecipients(String(form.get('to') ?? ''));
  if (bad.length > 0) return { error: `"${bad[0]}" isn't an email address.` };
  if (to.length === 0) return { error: 'Add who this is to.' };
  if (to.length > 20) return { error: 'That is more than 20 people. Send it in smaller groups.' };

  const written = String(form.get('text') ?? '').replace(/\r\n/g, '\n').trim();
  if (!written) return { error: 'Write a message first.' };
  if (written.length > 100_000) return { error: 'That message is too long to send.' };

  const files = form.getAll('files').filter((f): f is File => f instanceof File && f.size > 0);
  if (files.reduce((n, f) => n + f.size, 0) > MAX_FILES_BYTES) {
    return { error: 'Attachments can be 3 MB in total. Send a link for anything bigger.' };
  }

  const existing = threadId ? await getThread(threadId) : null;
  if (threadId && !existing) return { error: 'That conversation no longer exists.' };
  const last = existing?.messages.at(-1);
  const subject = existing
    ? replySubject(existing.thread.subject || '(no subject)')
    : oneLine(String(form.get('subject') ?? '')).slice(0, 500) || '(no subject)';

  let text = written;
  if (last) {
    const when = new Date(last.at).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    });
    const quoted = last.text.slice(0, 50_000).split('\n').map((l) => `> ${l}`).join('\n');
    text = `${written}\n\nOn ${when}, ${last.fromName || last.fromAddr} wrote:\n${quoted}`;
  }

  const attachments = await Promise.all(
    files.map(async (f) => ({
      name: oneLine(f.name).slice(0, 200) || 'attachment',
      type: f.type || 'application/octet-stream',
      size: f.size,
      data: Buffer.from(await f.arrayBuffer()).toString('base64'),
    })),
  );
  const refs = existing?.messages.map((m) => m.messageId) ?? [];
  const result = await send({ from, to, subject, text, refs, files: attachments });
  if (!result.ok) return { error: result.error };

  let saved: string | null = null;
  try {
    saved = await saveMessage({
      outgoing: true, address: from, fromName: '', fromAddr: from, toAddrs: to.join(', '),
      subject, text, messageId: result.messageId, refs, files: attachments,
      threadId: existing?.thread.id,
    });
  } catch (err) {
    // It has gone out: an error here would only invite sending it twice.
    console.error('Sent but not saved', err);
    return { sent: '', warning: "Sent, but a copy couldn't be saved here." };
  }
  revalidatePath('/', 'layout');
  return { sent: `Sent to ${to.join(', ')}.`, thread: saved ?? undefined, warning: result.warning };
}
