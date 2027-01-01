'use server';

import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import type { FormState } from '@/app/actions';
import { type Code, changeOwner, endSessions, newCode, requireUser } from '@/lib/auth';
import { addPasskey, removePasskey, startPasskey } from '@/lib/passkeys';

const text = (form: FormData, name: string) => String(form.get(name) ?? '').slice(0, 500);

export async function changePasswordAction(form: FormData): Promise<FormState> {
  await requireUser();
  const error = await changeOwner(text(form, 'password'), text(form, 'code'), { password: text(form, 'new-password') });
  return error ? { error } : null;
}

/** Nothing changes until a code from it comes back. */
export async function newCodeAction(): Promise<Code> {
  await requireUser();
  return newCode();
}

export async function changeCodeAction(form: FormData): Promise<FormState> {
  await requireUser();
  const error = await changeOwner(text(form, 'password'), text(form, 'code'), { secret: text(form, 'secret'), code: text(form, 'new-code') });
  return error ? { error } : null;
}

export async function startPasskeyAction(form: FormData) {
  await requireUser();
  return startPasskey(text(form, 'password'), text(form, 'code'));
}

export async function addPasskeyAction(answer: RegistrationResponseJSON): Promise<FormState> {
  await requireUser();
  const error = await addPasskey(answer);
  return error ? { error } : null;
}

export async function removePasskeyAction(id: string) {
  await requireUser();
  await removePasskey(String(id));
}

/** Signs out one device, or every one but this. */
export async function endSessionsAction(id: string) {
  await requireUser();
  await endSessions(String(id));
}
