'use client';

import { useActionState, useState, useTransition } from 'react';
import { claimAction, type Code, unlockAction } from '@/app/setup/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { CopyButton } from './CopyButton';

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
          <Input id="password" type="password" name="password" autoComplete="new-password" minLength={8} maxLength={500} required autoFocus
            value={password} onChange={(e) => setPassword(e.target.value)} />
          <FieldDescription>At least 8 characters. Your mailbox can reset your other accounts, so use one you don&apos;t use anywhere else.</FieldDescription>
        </Field>
        <Field>
          <FieldTitle>Scan this with an authenticator app</FieldTitle>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
            {/* eslint-disable-next-line @next/next/no-img-element -- drawn for this visit only */}
            <img src={code.qr} alt="QR code for your authenticator app" width={168} height={168} className="size-42 rounded-md border bg-white" />
            <div className="grid flex-1 basis-56 justify-items-start gap-3 text-sm/relaxed text-muted-foreground">
              <p>Any authenticator app works, including the one in your phone&apos;s password manager.</p>
              <p>On that phone right now? <a href={code.link} className="font-medium text-primary underline underline-offset-4">Open it there</a>, or type this key in:</p>
              <code className="font-mono text-[13px] tracking-wide text-foreground wrap-anywhere">{code.secret.match(/.{4}/g)?.join(' ')}</code>
              <CopyButton text={code.secret}>Copy the key</CopyButton>
            </div>
          </div>
        </Field>
        <Field>
          <FieldLabel htmlFor="code">The 6 digits it shows</FieldLabel>
          <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required className="max-w-40" />
          <FieldDescription>You&apos;ll need your password and a new code each time you sign in.</FieldDescription>
        </Field>
        {state?.error && !pending && <FieldError>{state.error}</FieldError>}
        <Button type="submit" className="max-sm:h-11" disabled={pending}>{pending ? 'Saving…' : 'Save and sign in'}</Button>
      </FieldGroup>
    </form>
  );
}
