'use client';

import { useActionState } from 'react';
import { signInAction } from '@/app/actions';

export function LoginForm({ askCode }: { askCode: boolean }) {
  const [state, action, pending] = useActionState(signInAction, null);
  return (
    <form action={action} className="login">
      <label className="field">
        Password
        <input type="password" name="password" autoComplete="current-password" required autoFocus />
      </label>
      {askCode && (
        <label className="field">
          Code from your authenticator app
          <input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
        </label>
      )}
      {state?.error && <p role="alert" className="error">{state.error}</p>}
      <button type="submit" className="btn btn-main" disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
