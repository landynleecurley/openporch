'use client';

import { useState } from 'react';
import { saveSendingAction } from '@/app/actions';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Section } from '../Section';
import { Fresh, SaveBar, useSave } from './Save';

type Props = {
  accountId: string;
  hasToken: boolean;
  tokenLost: boolean;
  /** Why the token can't be typed here, if it can't. */
  tokenField: 'open' | 'demo' | 'no-key';
};

export const Sending = (props: Props) => <Fresh>{(again) => <Form {...props} onDiscard={again} />}</Fresh>;

function Form({ accountId: saved, hasToken, tokenLost, tokenField, onDiscard }: Props & { onDiscard: () => void }) {
  const [accountId, setAccountId] = useState(saved);
  const [token, setToken] = useState('');
  const { save, pending, error } = useSave();
  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (pending) return;
      const data = new FormData();
      data.set('accountId', accountId);
      data.set('token', token);
      save(() => saveSendingAction(data), { then: () => setToken('') });
    }}>
      <Section id="sending" title="Cloudflare account" about="Your mail goes out through your own account there.">
        <Field>
          <FieldLabel htmlFor="account-id">Account ID</FieldLabel>
          <Input id="account-id" value={accountId} onChange={(e) => setAccountId(e.target.value)} maxLength={200} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </Field>
        <Field>
          <FieldLabel htmlFor="email-token">Email token</FieldLabel>
          <Input id="email-token" type="password" value={token} onChange={(e) => setToken(e.target.value)} maxLength={400} autoComplete="off" disabled={tokenField !== 'open'}
            placeholder={hasToken ? 'Saved. Paste a new one to replace it.' : ''} />
          <FieldDescription>
            {tokenField === 'demo' && 'Not used in the demo, so nothing can be entered here.'}
            {tokenField === 'no-key' && 'To save a token here, first set SETTINGS_KEY where the app runs. "npm run password" makes one.'}
            {tokenField === 'open' && 'Create it in Cloudflare with only the "Email Sending: Edit" permission. It is stored encrypted and never shown again.'}
          </FieldDescription>
          {tokenLost && <FieldError>The saved token can&apos;t be read because SETTINGS_KEY changed. Paste it again.</FieldError>}
        </Field>
      </Section>
      <SaveBar dirty={accountId !== saved || token !== ''} pending={pending} error={error} onDiscard={onDiscard} />
    </form>
  );
}
