'use client';

import { useRef, useState, useTransition } from 'react';
import { unstable_rethrow } from 'next/navigation';
import { X } from 'lucide-react';
import { saveSettingsAction } from '@/app/actions';
import { EMAIL_RE } from '@/lib/text';
import { LogoField, type LogoChoice } from './LogoField';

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
  const [addresses, setAddresses] = useState(saved);
  const [picture, setPicture] = useState<LogoChoice>(undefined);
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();

  /** The list with whatever is typed in the box, or null if that isn't an address. */
  const withTyped = () => {
    const next = typed.trim().toLowerCase();
    if (!next) return addresses;
    if (!EMAIL_RE.test(next)) {
      setError(`"${next}" isn't an email address. Write it in full, like hello@yourdomain.com.`);
      return null;
    }
    return addresses.includes(next) ? addresses : [...addresses, next];
  };
  const change = (next: string[]) => {
    setAddresses(next);
    setDone(false);
    setError('');
  };
  const add = () => {
    const next = withTyped();
    if (!next) return;
    change(next);
    setTyped('');
  };

  const submit = () => {
    // Someone who types an address and goes straight to Save means to add it.
    const all = withTyped();
    if (!all) return;
    change(all);
    setTyped('');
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
      onChange={() => setDone(false)}
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) submit();
      }}
    >
      <section>
        <h2>You and your addresses</h2>
        <label className="field">
          Your name
          <input name="name" defaultValue={name} maxLength={100} autoComplete="name" />
          <small>People you email see this next to your address.</small>
        </label>
        <LogoField saved={logo} choice={picture} onChoose={(p) => { setPicture(p); setDone(false); }} />
        <div className="field">
          <label htmlFor="new-address">Addresses</label>
          {addresses.length > 0 && (
            <ul className="owned">
              {addresses.map((a, i) => (
                <li key={a}>
                  <span>{a}</span>
                  {i === 0 ? (
                    <small>Default</small>
                  ) : (
                    <button type="button" className="link" onClick={() => change([a, ...addresses.filter((b) => b !== a)])}>
                      Make default
                    </button>
                  )}
                  <button type="button" className="icon" aria-label={`Remove ${a}`} title="Remove"
                    onClick={() => change(addresses.filter((b) => b !== a))}>
                    <X size={16} aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="adding">
            <input id="new-address" value={typed} placeholder="hello@yourdomain.com" inputMode="email" autoComplete="off"
              autoCapitalize="none" spellCheck={false}
              onChange={(e) => setTyped(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' || !typed.trim()) return;
                e.preventDefault();
                add();
              }} />
            <button type="button" className="btn" onClick={add}>Add</button>
          </div>
          <small>Use any domain you have in Cloudflare, or several. New emails start from the default address.</small>
        </div>
      </section>

      <section>
        <h2>Sending</h2>
        <p>Your mail goes out through your own Cloudflare account, with Email Sending turned on for the domain.</p>
        <label className="field">
          Cloudflare account ID
          <input name="accountId" defaultValue={accountId} maxLength={64} autoComplete="off" autoCapitalize="none" spellCheck={false} />
        </label>
        <label className="field">
          Email token
          <input name="token" type="password" maxLength={400} autoComplete="off" disabled={tokenField !== 'open'}
            placeholder={hasToken ? 'Saved. Paste a new one to replace it.' : ''} />
          <small>
            {tokenField === 'demo' && 'Not used in the demo, so nothing can be entered here.'}
            {tokenField === 'no-key' && 'To save a token here, first set SETTINGS_KEY where the app runs. "npm run password" makes one.'}
            {tokenField === 'open' && 'Create it in Cloudflare with only the "Email Sending: Edit" permission. It is stored encrypted and never shown again.'}
          </small>
          {tokenLost && <small className="error">The saved token can&apos;t be read because SETTINGS_KEY changed. Paste it again.</small>}
        </label>
      </section>

      <div className="saving">
        <button type="submit" className="btn btn-main" disabled={pending}>{pending ? 'Saving…' : 'Save'}</button>
        <p aria-live="polite">
          {error && !pending && <span className="error">{error}</span>}
          {done && !pending && <span className="ok">Saved.</span>}
        </p>
      </div>
    </form>
  );
}
