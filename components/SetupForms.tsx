'use client';

import { useActionState, useRef, useState, useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { type TestResult, saveYouAction, testSendingAction } from '@/app/setup/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useAddresses } from './AddressField';
import { Do, Go, Status } from './Guide';

export function YouForm({ name, addresses }: { name: string; addresses: string[] }) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const { take, field } = useAddresses(addresses, setError);
  const submit = () => {
    const all = take();
    if (!all) return;
    const data = new FormData(form.current!);
    data.set('addresses', all.join(','));
    start(async () => {
      try {
        const result = await saveYouAction(data);
        if (result?.error) setError(result.error);
      } catch (err) {
        unstable_rethrow(err);
        setError("The app didn't answer. Try again in a moment.");
      }
    });
  };
  return (
    <form ref={form} onSubmit={(e) => { e.preventDefault(); if (!pending) submit(); }}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="your-name">Your name</FieldLabel>
          <Input id="your-name" name="name" defaultValue={name} maxLength={100} autoComplete="name" />
          <FieldDescription>People you email see this next to your address.</FieldDescription>
        </Field>
        {field}
        {error && !pending && <FieldError>{error}</FieldError>}
        <Button type="submit" className="max-sm:h-11" disabled={pending}>{pending ? 'Saving…' : 'Save and continue'}</Button>
      </FieldGroup>
    </form>
  );
}

type Sending = {
  domain: string;
  address: string;
  accountId: string;
  hasToken: boolean;
  tokenLost: boolean;
  /** SETTINGS_KEY is set, so a token can be kept. */
  canSave: boolean;
  /** Where in Cloudflare the account and its tokens are. */
  home: string;
  tokens: string;
};

/** The account, the token and a real email to prove they work. */
export function SendingSteps({ domain, address, accountId, hasToken, tokenLost, canSave, home, tokens }: Sending) {
  const [typed, setTyped] = useState({ accountId, token: '', to: '' });
  const [state, action, pending] = useActionState(async (before: TestResult, form: FormData) => {
    const result = await testSendingAction(before, form);
    // It's saved by now, so there's no reason to keep it in the page.
    if (result && 'sentTo' in result) setTyped((now) => ({ ...now, token: '' }));
    return result;
  }, null);
  const box = (name: keyof typeof typed) => ({
    name, value: typed[name], autoComplete: 'off', autoCapitalize: 'none', spellCheck: false,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => setTyped({ ...typed, [name]: e.target.value }),
  });
  const saved = hasToken && !tokenLost;
  return (
    // `contents` keeps these in the same numbered list as the step before them.
    <form action={action} className="contents">
      <input type="hidden" name="domain" value={domain} />
      <Do title="Copy your account ID">
        <p>On Cloudflare&apos;s Account home, open the menu next to your account&apos;s name and choose <b>Copy account ID</b>.</p>
        <Go href={home}>Open Account home</Go>
        <Field>
          <FieldLabel htmlFor="account-id">Cloudflare account ID</FieldLabel>
          <Input id="account-id" {...box('accountId')} required maxLength={300} placeholder="32 letters and numbers" />
        </Field>
      </Do>
      <Do title="Make an email token">
        <p>This is what lets the app send, and nothing else. Under <b>API Tokens</b>, press <b>Create Token</b>, then <b>Get started</b> next to Create Custom Token.</p>
        <ul className="grid list-disc gap-1.5 pl-5">
          <li>Name it anything, such as OpenPorch.</li>
          <li>For <b>Permissions</b>, choose <b>Account</b>, <b>Email Sending</b> and <b>Edit</b>.</li>
          <li>For <b>Account Resources</b>, include your account.</li>
          <li>Press <b>Continue to summary</b>, then <b>Create Token</b>. Cloudflare shows it once, so copy it now.</li>
        </ul>
        <Go href={tokens}>Open API Tokens</Go>
        <Field>
          <FieldLabel htmlFor="email-token">Email token</FieldLabel>
          <Input id="email-token" type="password" {...box('token')} required={!saved} maxLength={400} disabled={!canSave}
            placeholder={saved ? 'Saved. Paste a new one to replace it.' : ''} />
          <FieldDescription>{canSave ? "It's encrypted before it's saved, and never shown again." : 'To save a token here, first set SETTINGS_KEY where the app runs. "npm run password" makes one.'}</FieldDescription>
          {tokenLost && <FieldError>The saved token can&apos;t be read because SETTINGS_KEY changed. Paste it again.</FieldError>}
        </Field>
      </Do>
      <Do title="Send yourself a test">
        <p>Use a mailbox somewhere else, so you see what other people will get.</p>
        <Field>
          <FieldLabel htmlFor="test-to">Send it to</FieldLabel>
          <Input id="test-to" type="email" inputMode="email" {...box('to')} required maxLength={320} placeholder="you@another-mailbox.com" />
          <FieldDescription>It comes from {address}.</FieldDescription>
        </Field>
        <Button type="submit" className="max-sm:h-11 max-sm:w-full" disabled={pending}>{pending ? 'Sending…' : 'Save and send a test'}</Button>
        {state && !pending && ('error' in state
          ? <FieldError>{state.error}</FieldError>
          : <Status is="done" title={`Sent to ${state.sentTo}`}>Check that it arrived. If it&apos;s in spam, mark it as not spam. That&apos;s common for the first few emails from a new sender.</Status>)}
      </Do>
    </form>
  );
}
