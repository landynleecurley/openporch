'use server';

import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser, signIn, signOut } from '@/lib/auth';
import { clickUnsubscribe } from '@/lib/automatic';
import { query } from '@/lib/db';
import { readCloudflare, readYou } from '@/lib/forms';
import { cleanHtml, textToHtml, writtenText } from '@/lib/html';
import { mailPath } from '@/lib/links';
import {
  type Change, type ListQuery, changeThreads, deleteThreads, getMessage, isChange, isId, listIds, restoreThreads, runFilterOnAll,
} from '@/lib/mailbox';
import {
  allowSender, blockSender, deleteFilter, deleteLabel, deleteTemplate, distrustSenders, getLabels, labelThreads, saveFilter, saveLabel, saveTemplate, trustSenders,
} from '@/lib/rules';
import { askForPasskey, signInWithPasskey } from '@/lib/passkeys';
import { send } from '@/lib/send';
import { getSettings, newInboundKey, savePicture, savePrefs, saveSettings } from '@/lib/settings';
import { EMAIL_RE, MAX_PICTURE_BYTES, clean, pictureType, oneLine, parseMailto, parseRecipients, readSender, unsubscribeWay } from '@/lib/text';
import { COLORS, type Color, type FilterActions, type Prefs, type ThreadState } from '@/lib/types';
import { knownZone } from '@/lib/when';

export type FormState = { error: string } | null;
export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const error = await signIn(
    String(form.get('password') ?? '').slice(0, 500),
    String(form.get('code') ?? '').slice(0, 20),
  );
  if (error) return { error };
  redirect(mailPath(form.get('to')));
}

export async function askForPasskeyAction() {
  return askForPasskey();
}

export async function passkeySignInAction(answer: AuthenticationResponseJSON, to: string): Promise<{ error: string }> {
  const error = await signInWithPasskey(answer);
  if (error) return { error };
  redirect(mailPath(to));
}

export async function signOutAction() {
  await signOut();
  redirect('/');
}

export async function saveProfileAction(form: FormData): Promise<FormState> {
  await requireUser();
  const you = readYou(form);
  if ('error' in you) return you;
  const { accountId } = await getSettings();
  await saveSettings({ ...you, accountId });
  revalidatePath('/', 'layout');
  return null;
}

/** Changes your logo or photo, or takes it away. */
export async function savePictureAction(which: 'logo' | 'photo', file: File | null): Promise<FormState> {
  await requireUser();
  if (which !== 'logo' && which !== 'photo') return { error: 'There is no such picture.' };
  if (file === null) await savePicture(which, null);
  else {
    if (!(file instanceof File) || file.size > MAX_PICTURE_BYTES) return { error: 'Pictures can be up to 500 KB.' };
    const data = new Uint8Array(await file.arrayBuffer());
    const type = pictureType(data);
    if (!type || (which === 'photo' && type === 'image/svg+xml')) return { error: 'That has to be a PNG, JPG or WebP picture.' };
    await savePicture(which, { data, type });
  }
  revalidatePath('/', 'layout');
  return null;
}

export async function saveSendingAction(form: FormData): Promise<FormState> {
  await requireUser();
  const cloudflare = readCloudflare(form);
  if ('error' in cloudflare) return cloudflare;
  const { name, addresses } = await getSettings();
  await saveSettings({ name, addresses, ...cloudflare });
  revalidatePath('/', 'layout');
  return null;
}

export async function newInboundKeyAction(): Promise<string> {
  await requireUser();
  return newInboundKey();
}

/** Some conversations, or every one in a list. */
export type Target = string[] | ListQuery;

const refresh = () => revalidatePath('/', 'layout');

/** What the browser sends can be anything, so check it before using it. */
async function idsOf(target: Target): Promise<string[]> {
  if (Array.isArray(target)) return target.filter(isId).slice(0, 1000);
  const { view, label, address, search, timeZone, tab } = target;
  if (view === 'label' ? !isId(label) : !['inbox', 'starred', 'snoozed', 'sent', 'archive', 'all', 'spam', 'trash'].includes(view)) return [];
  return listIds({
    view, label, tab: tab === 'main' || tab === 'lists' ? tab : undefined,
    address: address ? String(address).slice(0, 320) : undefined,
    search: search ? String(search).slice(0, 500) : undefined,
    timeZone: knownZone(timeZone),
  });
}

/** `before` is how they were, for Undo. It's empty when there are too many to put back. */
export async function changeThreadsAction(target: Target, change: Change, until = 0): Promise<{ count: number; before: ThreadState[] }> {
  await requireUser();
  if (!isChange(change)) return { count: 0, before: [] };
  if (change === 'snooze' && !(until > Date.now() && until < Date.now() + 5 * 365 * 86_400_000)) return { count: 0, before: [] };
  const ids = await idsOf(target);
  if (ids.length === 0) return { count: 0, before: [] };
  const before = await changeThreads(ids, change, { until, ours: (await getSettings()).addresses });
  refresh();
  return { count: before.length, before: before.length <= 1000 ? before : [] };
}

export async function restoreThreadsAction(states: ThreadState[]) {
  await requireUser();
  const good = states.slice(0, 1000).filter((s) => isId(s.id) && ['inbox', 'archive', 'sent', 'spam', 'trash'].includes(s.folder));
  if (good.length > 0) await restoreThreads(good);
  refresh();
}

/** For good. */
export async function deleteThreadsAction(target: string[] | 'trash' | 'spam') {
  await requireUser();
  if (target === 'trash' || target === 'spam') await deleteThreads(target);
  else await deleteThreads(target.filter(isId));
  refresh();
}

export async function labelThreadsAction(target: Target, label: string, on: boolean) {
  await requireUser();
  const ids = await idsOf(target);
  if (isId(label) && ids.length > 0) await labelThreads(ids, label, on);
  refresh();
}

export async function saveLabelAction(id: string | null, name: string, color: Color): Promise<{ error: string } | { error?: undefined; id: string }> {
  await requireUser();
  const label = oneLine(clean(name)).slice(0, 60);
  if (!label) return { error: 'Give the label a name.' };
  if (!COLORS.includes(color) || (id !== null && !isId(id))) return { error: 'Choose a color.' };
  const saved = await saveLabel(id, label, color);
  if (!saved) return { error: `There's already a label called "${label}".` };
  refresh();
  return { id: saved };
}

export async function deleteLabelAction(id: string) {
  await requireUser();
  if (isId(id)) await deleteLabel(id);
  refresh();
}

/** Adds a filter, or changes the one with this ID. */
export async function saveFilterAction(id: string | null, search: string, wanted: FilterActions, existing: boolean): Promise<{ error: string } | { error?: undefined; matched: number }> {
  await requireUser();
  const query = oneLine(clean(search)).slice(0, 500);
  if (!query) return { error: 'Say which emails this is for.' };
  if (id !== null && !isId(id)) return { error: 'That filter is gone.' };
  const label = wanted.label && (await getLabels()).some((l) => l.id === wanted.label) ? wanted.label : undefined;
  const actions: FilterActions = {
    ...(label && { label }),
    ...Object.fromEntries((['archive', 'read', 'star', 'trash', 'spam', 'neverSpam'] as const).filter((k) => wanted[k]).map((k) => [k, true])),
  };
  if (Object.keys(actions).length === 0) return { error: 'Choose what should happen to them.' };
  await saveFilter(id, query, actions);
  const matched = existing ? await runFilterOnAll(query, actions) : 0;
  refresh();
  return { matched };
}

export async function deleteFilterAction(id: string) {
  await requireUser();
  if (isId(id)) await deleteFilter(id);
  refresh();
}

export async function blockSenderAction(address: string, block: boolean) {
  await requireUser();
  if (address.length <= 320) await (block ? blockSender(readSender(address) ?? address) : allowSender(address));
  refresh();
}

/** Mail from them isn't spam, or go back to checking it. */
export async function trustSenderAction(address: string, trust: boolean) {
  await requireUser();
  if (EMAIL_RE.test(address) && address.length <= 320) await (trust ? trustSenders : distrustSenders)([address]);
  refresh();
}

/** Adds a template, or changes the one with this ID. */
export async function saveTemplateAction(id: string | null, name: string, subject: string, html: string): Promise<FormState> {
  await requireUser();
  const title = oneLine(clean(name)).slice(0, 100);
  if (!title) return { error: 'Give the template a name.' };
  if (id !== null && !isId(id)) return { error: 'That template is gone.' };
  if (html.length > 200_000) return { error: 'That is too long for a template.' };
  await saveTemplate(id, title, oneLine(clean(subject)).slice(0, 500), cleanHtml(html));
  refresh();
  return null;
}

export async function deleteTemplateAction(id: string) {
  await requireUser();
  if (isId(id)) await deleteTemplate(id);
  refresh();
}

/** Saves the preferences it's given, each checked. */
export async function savePrefsAction(p: Partial<Prefs>): Promise<FormState> {
  await requireUser();
  const next: Partial<Prefs> = {};
  if (p.undo !== undefined) next.undo = [0, 5, 10, 20, 30].includes(p.undo) ? p.undo : 10;
  if (p.theme !== undefined) next.theme = p.theme === 'light' || p.theme === 'dark' ? p.theme : 'system';
  if (p.density !== undefined) next.density = p.density === 'compact' ? 'compact' : 'comfortable';
  for (const key of ['shortcuts', 'replyAll', 'next', 'pictures', 'tabs', 'spamCheck', 'askedInstall'] as const) if (p[key] !== undefined) next[key] = p[key] === true;
  if (p.signatures !== undefined) {
    const { addresses } = await getSettings();
    const all = Object.entries(p.signatures).filter(([a]) => addresses.includes(a)).map(([a, html]) => [a, cleanHtml(String(html))]);
    if (all.some(([, html]) => html.length > 50_000)) return { error: 'That signature is too long.' };
    next.signatures = Object.fromEntries(all.filter(([, html]) => writtenText(html) || html.includes('<img')));
  }
  if (p.vacation !== undefined) {
    const v = p.vacation;
    const time = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? n : null);
    const html = cleanHtml(String(v.html)).slice(0, 100_000);
    if (v.on && !writtenText(html)) return { error: 'Write the reply people should get.' };
    const [start, end] = [time(v.start), time(v.end)];
    if (start && end && end <= start) return { error: 'The last day has to be after the first.' };
    next.vacation = { on: v.on === true, start, end, subject: oneLine(clean(v.subject)).slice(0, 500), html, knownOnly: v.knownOnly === true };
    // A new vacation tells everyone again.
    await query('DELETE FROM vacation_replies');
  }
  await savePrefs(next);
  refresh();
  return null;
}

/** Returns a page to open when the sender wants it done there. */
export async function unsubscribeAction(messageId: string): Promise<{ error: string } | { error?: undefined; page?: string }> {
  await requireUser();
  const found = await getMessage(messageId);
  const way = found && unsubscribeWay(found.message.unsubscribe, found.message.unsubscribeClick);
  if (!way) return { error: "This sender didn't say how to unsubscribe." };
  if (way.way === 'page') return { page: way.to };
  if (way.way === 'click') {
    if (await clickUnsubscribe(way.to)) return {};
    return { page: way.to };
  }
  const mail = parseMailto(way.to);
  const to = mail && parseRecipients(mail.to).ok[0];
  if (!to || !EMAIL_RE.test(to)) return { error: "The sender's unsubscribe address doesn't work." };
  const { addresses } = await getSettings();
  const from = addresses.find((a) => found.message.toAddrs.toLowerCase().includes(a)) ?? addresses[0];
  const text = mail.body || 'Please unsubscribe me.';
  const result = await send({ from, to: [to], subject: mail.subject || 'Unsubscribe', text, html: textToHtml(text), refs: [], files: [] });
  return result.ok ? {} : { error: result.error };
}
