'use server';

import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import { requireUser } from '@/lib/auth';
import {
  type DraftInput, type SendStatus, copyFiles, deleteDraft, deleteDraftFile, draftProblem, getDraft, queueDraft, saveDraft, sendDue, sendStatus, takeBack,
} from '@/lib/drafts';
import { getMessage, isId } from '@/lib/mailbox';
import { getSettings } from '@/lib/settings';
import { clean, oneLine } from '@/lib/text';
import type { Draft } from '@/lib/types';

/* What the writing window does. Everything typed is saved as a draft along the way. */

function checked(d: DraftInput): DraftInput | null {
  const list = (s: unknown) => oneLine(clean(String(s ?? ''))).slice(0, 5000);
  if (!isId(d.id) || !['new', 'reply', 'forward'].includes(d.kind) || String(d.html).length > 1_000_000) return null;
  return {
    id: d.id, kind: d.kind, quote: d.quote === true,
    threadId: isId(d.threadId) ? d.threadId : null, quoteOf: isId(d.quoteOf) ? d.quoteOf : null,
    from: list(d.from).toLowerCase(), to: list(d.to), cc: list(d.cc), bcc: list(d.bcc),
    subject: list(d.subject).slice(0, 500), html: clean(String(d.html)),
  };
}

/** False when it can't be saved any more, because it was sent. Runs while you type, so it refreshes nothing. */
export async function saveDraftAction(draft: DraftInput): Promise<boolean> {
  await requireUser();
  const d = checked(draft);
  return d ? saveDraft(d) : false;
}

/** Starts a forward, bringing along the files of the email it's about. */
export async function startForwardAction(draft: DraftInput): Promise<Draft | null> {
  await requireUser();
  const d = checked(draft);
  if (!d?.quoteOf || !(await getMessage(d.quoteOf)) || !(await saveDraft(d))) return null;
  await copyFiles(d.quoteOf, d.id);
  return getDraft(d.id);
}

export async function removeFileAction(id: string) {
  await requireUser();
  if (isId(id)) await deleteDraftFile(id);
}

export async function discardDraftAction(id: string) {
  await requireUser();
  if (isId(id)) await deleteDraft(id);
  revalidatePath('/', 'layout');
}

/** For showing changed drafts once a writing window closes. */
export async function refreshAction() {
  await requireUser();
  revalidatePath('/', 'layout');
}

/** `at` is for later. Otherwise it goes once it can no longer be taken back, in `wait` seconds. */
export async function sendDraftAction(draft: DraftInput, at?: number): Promise<{ error: string } | { error?: undefined; wait: number }> {
  await requireUser();
  const d = checked(draft);
  if (!d) return { error: 'That message is too long to send.' };
  const now = Date.now();
  if (at !== undefined && !(at > now + 30_000 && at < now + 5 * 365 * 86_400_000)) return { error: 'Choose a time that is still ahead.' };
  if (!(await saveDraft(d))) return { error: 'This was sent already.' };
  const saved = await getDraft(d.id);
  const problem = saved && (await draftProblem(saved));
  if (problem) return { error: problem };
  const wait = at === undefined ? (await getSettings()).prefs.undo : 0;
  await queueDraft(d.id, at ?? now + wait * 1000);
  if (at === undefined) {
    // Sends it even when the browser is closed right away.
    after(async () => {
      await new Promise((done) => setTimeout(done, wait * 1000 + 300));
      await sendDue();
    });
  }
  revalidatePath('/', 'layout');
  return { wait };
}

/** Undo send, or cancel a scheduled one. Null when it has already gone. */
export async function takeBackAction(id: string): Promise<Draft | null> {
  await requireUser();
  const draft = isId(id) ? await takeBack(id) : null;
  revalidatePath('/', 'layout');
  return draft;
}

export async function sendStatusAction(id: string): Promise<SendStatus> {
  await requireUser();
  if (!isId(id)) return { state: 'gone' };
  await sendDue();
  const status = await sendStatus(id);
  if (status.state !== 'waiting') revalidatePath('/', 'layout');
  return status;
}
