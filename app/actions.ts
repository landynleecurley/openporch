'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireUser, signIn, signOut } from '@/lib/auth';
import { DEMO } from '@/lib/config';
import { clickUnsubscribe } from '@/lib/automatic';
import { query } from '@/lib/db';
import { cleanHtml, textToHtml, writtenText } from '@/lib/html';
import {
  type Change, type ListQuery, changeThreads, deleteThreads, getMessage, isChange, isId, listIds, restoreThreads, runFilterOnAll,
} from '@/lib/mailbox';
import {
  addFilter, addTemplate, allowSender, blockSender, deleteFilter, deleteLabel, deleteTemplate, getLabels, labelThreads, saveLabel,
} from '@/lib/rules';
import { send } from '@/lib/send';
import { getSettings, newInboundKey, saveLogo, savePrefs, saveSettings } from '@/lib/settings';
import { EMAIL_RE, MAX_LOGO_BYTES, clean, logoType, oneLine, parseMailto, parseRecipients, unsubscribeWay } from '@/lib/text';
import { COLORS, type Color, type FilterActions, type Prefs, type ThreadState } from '@/lib/types';

export type FormState = { error: string } | null;
export async function signInAction(_: FormState, form: FormData): Promise<FormState> {
  const error = await signIn(
    String(form.get('password') ?? '').slice(0, 500),
    String(form.get('code') ?? '').slice(0, 20),
  );
  if (error) return { error };
  redirect('/mail');
}

export async function signOutAction() {
  await signOut();
  redirect('/');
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
    timeZone: safeZone(timeZone),
  });
}

/** Postgres refuses a time zone it doesn't know. */
function safeZone(zone: unknown): string {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: String(zone) }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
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

export async function addFilterAction(search: string, wanted: FilterActions, existing: boolean): Promise<{ error: string } | { error?: undefined; matched: number }> {
  await requireUser();
  const query = oneLine(clean(search)).slice(0, 500);
  if (!query) return { error: 'Say which emails this is for.' };
  const label = wanted.label && (await getLabels()).some((l) => l.id === wanted.label) ? wanted.label : undefined;
  const actions: FilterActions = {
    ...(label && { label }),
    ...Object.fromEntries((['archive', 'read', 'star', 'trash', 'spam', 'neverSpam'] as const).filter((k) => wanted[k]).map((k) => [k, true])),
  };
  if (Object.keys(actions).length === 0) return { error: 'Choose what should happen to them.' };
  await addFilter(query, actions);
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
  if (address.length <= 320) await (block ? blockSender(address) : allowSender(address));
  refresh();
}

export async function addTemplateAction(name: string, subject: string, html: string): Promise<FormState> {
  await requireUser();
  const title = oneLine(clean(name)).slice(0, 100);
  if (!title) return { error: 'Give the template a name.' };
  if (html.length > 200_000) return { error: 'That is too long for a template.' };
  await addTemplate(title, oneLine(clean(subject)).slice(0, 500), cleanHtml(html));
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
  for (const key of ['shortcuts', 'pictures', 'tabs', 'askedInstall'] as const) if (p[key] !== undefined) next[key] = p[key] === true;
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
