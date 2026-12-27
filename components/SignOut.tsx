'use client';

import { signOutAction } from '@/app/actions';
import { clearDrafts } from './SendForm';

export function SignOut({ className }: { className: string }) {
  return (
    <form action={signOutAction} onSubmit={clearDrafts} className={className}>
      <button type="submit" className="link">Sign out</button>
    </form>
  );
}
