'use client';

import { useRef, useState, useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { saveSettingsAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useAddresses } from './AddressField';
import { LogoField, type LogoChoice } from './LogoField';
import { Section } from './Section';

type Props = {
  name: string;
  addresses: string[];
  accountId: string;
  logo: string | null;
  hasToken: boolean;
  tokenLost: boolean;
  /** Why the token can't be typed here, if it can't. */
  tokenField: 'open' | 'demo' | 'no-key';
};

export function SettingsForm({ name, addresses: saved, accountId, logo, hasToken, tokenLost, tokenField }: Props) {
  const form = useRef<HTMLFormElement>(null);
  const [picture, setPicture] = useState<LogoChoice>(undefined);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  const { take, field } = useAddresses(saved, (problem) => { setDone(false); setError(problem); });

  const submit = () => {
    const all = take();
    if (!all) return;
    const data = new FormData(form.current!);
    data.set('addresses', all.join(','));
    if (picture !== undefined) data.set('logo', picture ?? 'remove');
    start(async () => {
      try {
        const result = await saveSettingsAction(data);
        if (result?.error) return setError(result.error);
        const token = form.current?.elements.namedItem('token') as HTMLInputElement | null;
        if (token) token.value = '';
        setPicture(undefined);
        setDone(true);
      } catch (err) {
        unstable_rethrow(err);
        setError("The app didn't answer. Reload the page to see whether this was saved.");
      }
    });
  };

  return (
    <form
      ref={form}
      className="grid gap-4"
      onChange={() => setDone(false)}
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) submit();
      }}
    >
      <Section title="You and your addresses">
        <Field>
          <FieldLabel htmlFor="your-name">Your name</FieldLabel>
          <Input id="your-name" name="name" defaultValue={name} maxLength={100} autoComplete="name" />
          <FieldDescription>People you email see this next to your address.</FieldDescription>
        </Field>
        <LogoField saved={logo} choice={picture} onChoose={(p) => { setPicture(p); setDone(false); }} />
        {field}
      </Section>

      <Section title="Sending" about="Your mail goes out through your own Cloudflare account, with Email Sending turned on for the domain.">
        <Field>
          <FieldLabel htmlFor="account-id">Cloudflare account ID</FieldLabel>
          <Input id="account-id" name="accountId" defaultValue={accountId} maxLength={64} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field>
          <FieldLabel htmlFor="email-token">Email token</FieldLabel>
          <Input id="email-token" name="token" type="password" maxLength={400} autoComplete="off" disabled={tokenField !== 'open'}
            placeholder={hasToken ? 'Saved. Paste a new one to replace it.' : ''} />
          <FieldDescription>
            {tokenField === 'demo' && 'Not used in the demo, so nothing can be entered here.'}
            {tokenField === 'no-key' && 'To save a token here, first set SETTINGS_KEY where the app runs. "npm run password" makes one.'}
            {tokenField === 'open' && 'Create it in Cloudflare with only the "Email Sending: Edit" permission. It is stored encrypted and never shown again.'}
          </FieldDescription>
          {tokenLost && <FieldError>The saved token can&apos;t be read because SETTINGS_KEY changed. Paste it again.</FieldError>}
        </Field>
      </Section>

      <div className="flex flex-wrap items-center gap-3 pb-2">
        <Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save'}</Button>
        <p aria-live="polite" className="text-sm">
          {error && !pending && <span className="text-destructive">{error}</span>}
          {done && !pending && <span className="text-primary">Saved.</span>}
        </p>
      </div>
    </form>
  );
}
