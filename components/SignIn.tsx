'use client';

import { useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { WebAuthnAbortService, browserSupportsWebAuthn, startAuthentication } from '@simplewebauthn/browser';
import { Fingerprint, LoaderCircle } from 'lucide-react';
import { askForPasskeyAction, passkeySignInAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { LoginForm } from './LoginForm';

const never = () => () => {};

/** Your passkey first, when this mailbox has one. The password and code are there when it doesn't work. */
export function SignIn({ passkey, askCode, to }: { passkey: boolean; askCode: boolean; to: string }) {
  const able = useSyncExternalStore(never, browserSupportsWebAuthn, () => true);
  const [typing, setTyping] = useState(false);
  const [note, setNote] = useState('');
  const [pending, start] = useTransition();
  /** They chose the password while the device was still asking. */
  const left = useRef(false);

  const type = (why = '') => { setNote(why); setTyping(true); };
  const open = () => start(async () => {
    left.current = false;
    let why = "The passkey didn't work.";
    try {
      const answer = await startAuthentication({ optionsJSON: await askForPasskeyAction() });
      if (left.current) return;
      why = (await passkeySignInAction(answer, to)).error;
    } catch (err) {
      // Going to your mail is an error too, to Next.js.
      unstable_rethrow(err);
    }
    if (!left.current) type(`${why} Use your password${askCode ? ' and code' : ''} instead.`);
  });
  const leave = () => {
    left.current = true;
    WebAuthnAbortService.cancelCeremony();
    type();
  };

  const offer = passkey && able;
  const button = (first: boolean) => (
    <Button type="button" size="lg" variant={first ? 'default' : 'outline'} className="h-11" disabled={pending} onClick={open}>
      {pending ? <LoaderCircle className="animate-spin" /> : <Fingerprint />}{pending ? 'Waiting for your passkey…' : first ? 'Sign in with a passkey' : 'Use a passkey'}
    </Button>
  );
  if (offer && !typing) {
    return (
      <div className="grid gap-3">
        <p className="mb-1 text-sm text-muted-foreground">Use your fingerprint, face or screen lock.</p>
        {button(true)}
        <Button type="button" size="lg" variant="ghost" className="h-11" onClick={leave}>Use your password{askCode && ' and code'}</Button>
      </div>
    );
  }
  return (
    <div className="grid gap-3">
      <LoginForm askCode={askCode} to={to} note={note} />
      {offer && button(false)}
    </div>
  );
}
