'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { CircleAlert, Info, LoaderCircle } from 'lucide-react';
import { type FormState, signInAction } from '@/app/actions';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { saveZone } from './Clock';
import { CodeInput } from './CodeInput';
import { PasswordInput } from './PasswordInput';
// Android may offer to install the app while you're still here.
import './install';

/** `note` says why you're here, when a passkey didn't work. */
export function LoginForm({ askCode, to, note }: { askCode: boolean; to: string; note?: string }) {
  const form = useRef<HTMLFormElement>(null);
  const passwordBox = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [state, action, pending] = useActionState(async (before: FormState, data: FormData) => {
    const result = await signInAction(before, data).finally(() => { busy.current = false; });
    // The password may be right, so it stays. A code only works for a moment.
    setCode('');
    passwordBox.current?.select();
    return result;
  }, null);
  const wrong = !!state?.error && !pending;

  // So the first times you see are already yours.
  useEffect(saveZone, []);

  return (
    <form ref={form} action={action} onSubmit={(e) => {
      // The last digit and the Enter key both send it.
      if (busy.current) e.preventDefault();
      busy.current = true;
    }}>
      <input type="hidden" name="to" value={to} />
      <FieldGroup className="gap-5">
        {note && !state?.error && <Alert role="status"><Info /><AlertDescription>{note}</AlertDescription></Alert>}
        {wrong && <Alert variant="destructive" className="border-destructive/30 bg-destructive/5"><CircleAlert /><AlertDescription>{state.error}</AlertDescription></Alert>}
        <Field data-invalid={wrong || undefined}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordInput ref={passwordBox} id="password" name="password" autoComplete="current-password" autoFocus aria-invalid={wrong || undefined} className="h-11" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {askCode && (
          <Field data-invalid={wrong || undefined}>
            <FieldLabel htmlFor="code">Code from your authenticator app</FieldLabel>
            <CodeInput id="code" name="code" className="max-w-none" invalid={wrong} value={code} onChange={setCode} onComplete={() => form.current?.requestSubmit()} />
          </Field>
        )}
        <Button type="submit" size="lg" className="h-11" disabled={pending}>{pending && <LoaderCircle className="animate-spin" />}{pending ? 'Signing in…' : 'Sign in'}</Button>
      </FieldGroup>
    </form>
  );
}
