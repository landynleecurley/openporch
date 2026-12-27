'use client';

import { useActionState } from 'react';
import { signInAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
// Android may offer to install the app while you're still here.
import './install';

export function LoginForm({ askCode }: { askCode: boolean }) {
  const [state, action, pending] = useActionState(signInAction, null);
  return (
    <form action={action}>
      <FieldGroup className="gap-5">
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <Input id="password" type="password" name="password" autoComplete="current-password" required autoFocus />
        </Field>
        {askCode && (
          <Field>
            <FieldLabel htmlFor="code">Code from your authenticator app</FieldLabel>
            <Input id="code" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
          </Field>
        )}
        {state?.error && <FieldError>{state.error}</FieldError>}
        <Button type="submit" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</Button>
      </FieldGroup>
    </form>
  );
}
