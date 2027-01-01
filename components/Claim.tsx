'use client';

import { useActionState, useState, useTransition } from 'react';
import { claimAction, unlockAction } from '@/app/setup/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import type { Code } from '@/lib/auth';
import { CodeInput } from './CodeInput';
import { PasswordInput } from './PasswordInput';
import { Scan } from './Scan';

/** Makes a new copy yours: the key only you know, then a password and an authenticator app. */
export function Claim() {
  const [key, setKey] = useState('');
  const [code, setCode] = useState<Code | null>(null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  if (code) return <Password settingsKey={key} code={code} />;

  const unlock = () => start(async () => {
    const result = await unlockAction(key).catch(() => ({ error: "The app didn't answer. Try again in a moment." }));
    if ('error' in result) setError(result.error);
    else setCode(result);
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!pending) unlock(); }}>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="settings-key">SETTINGS_KEY</FieldLabel>
          <Input id="settings-key" type="password" autoComplete="off" required autoFocus maxLength={500} value={key} onChange={(e) => setKey(e.target.value)} />
          <FieldDescription>The value you entered when you deployed this copy, or put in <code>.env.local</code>. It shows that this copy is yours. Lost it? Set a new one there and deploy again.</FieldDescription>
        </Field>
        {error && !pending && <FieldError>{error}</FieldError>}
        <Button type="submit" className="max-sm:h-11" disabled={pending}>{pending ? 'Checking…' : 'Continue'}</Button>
      </FieldGroup>
    </form>
  );
}

function Password({ settingsKey, code }: { settingsKey: string; code: Code }) {
  const [state, action, pending] = useActionState(claimAction, null);
  // A wrong code shouldn't mean typing the password again.
  const [password, setPassword] = useState('');
  return (
    <form action={action}>
      <input type="hidden" name="key" value={settingsKey} />
      <input type="hidden" name="secret" value={code.secret} />
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="password">Choose a password</FieldLabel>
          <PasswordInput id="password" name="password" autoComplete="new-password" minLength={8} autoFocus
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <FieldDescription>At least 8 characters. Your mailbox can reset your other accounts, so use one you don&apos;t use anywhere else.</FieldDescription>
        </Field>
        <Field>
          <FieldTitle>Scan this with an authenticator app</FieldTitle>
          <Scan code={code} />
        </Field>
        <Field>
          <FieldLabel htmlFor="code">The 6 digits it shows</FieldLabel>
          <CodeInput id="code" name="code" />
          <FieldDescription>You&apos;ll need your password and a new code each time you sign in, until you add a passkey in Settings.</FieldDescription>
        </Field>
        {state?.error && !pending && <FieldError>{state.error}</FieldError>}
        <Button type="submit" className="max-sm:h-11" disabled={pending}>{pending ? 'Saving…' : 'Save and sign in'}</Button>
      </FieldGroup>
    </form>
  );
}
