'use client';

import { useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { type PublicKeyCredentialCreationOptionsJSON, browserSupportsWebAuthn, sendSignal, startRegistration } from '@simplewebauthn/browser';
import { Fingerprint } from 'lucide-react';
import type { FormState } from '@/app/actions';
import { addPasskeyAction, removePasskeyAction, startPasskeyAction } from '@/app/mail/settings/actions';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import type { Passkey } from '@/lib/passkeys';
import { useMail } from '../Mail';
import { OWNED, Section } from '../Section';
import { Time } from '../Time';
import { BOX, Form, Known } from './Security';

const never = () => () => {};

export function Passkeys({ passkeys, askCode }: { passkeys: Passkey[]; askCode: boolean }) {
  const { toast, confirm } = useMail();
  const router = useRouter();
  const [pending, start] = useTransition();
  const able = useSyncExternalStore(never, browserSupportsWebAuthn, () => true);

  const remove = async ({ id, name }: Passkey) => {
    if (!(await confirm({ title: 'Remove this passkey?', text: `The one from ${name} won't open your mail anymore. Your password still does.`, yes: 'Remove', bad: true }))) return;
    start(async () => {
      try {
        await removePasskeyAction(id);
        // So this device stops offering it, where browsers can do that.
        void sendSignal({ signalName: 'unknownCredential', rpID: location.hostname, credentialID: id }).catch(() => {});
        router.refresh();
        toast({ text: 'Passkey removed.', seconds: 4 });
      } catch { toast({ text: "That didn't work. Try again.", bad: true }); }
    });
  };

  return (
    <Section id="passkeys" title="Passkeys" about={`Sign in with your fingerprint, face or screen lock. If a passkey doesn't work, your password${askCode ? ' and code still do' : ' still does'}.`}>
      {passkeys.length > 0 && (
        <ul className={OWNED}>
          {passkeys.map((key) => (
            <li key={key.id}>
              <Fingerprint className="size-4.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 py-1.5 pl-1">
                <span className="block font-medium">{key.name}</span>
                <span className="flex flex-wrap gap-x-3 text-muted-foreground">
                  <span>Added <Time at={key.since} long /></span>
                  <span>{key.used === null ? 'Not used yet' : <>Last used <Time at={key.used} long /></>}</span>
                </span>
                {key.elsewhere && <span className="block wrap-anywhere text-muted-foreground">Only works on {key.elsewhere}</span>}
              </span>
              <Button type="button" variant="ghost" size="sm" className="max-md:h-10" disabled={pending} aria-label={`Remove the passkey from ${key.name}`} onClick={() => void remove(key)}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      {able ? <AddPasskey askCode={askCode} /> : <p className="text-sm text-muted-foreground">This browser can&apos;t make passkeys. Try a newer one, or your phone.</p>}
    </Section>
  );
}

function AddPasskey({ askCode }: { askCode: boolean }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  /** Kept while the dialog is open, so trying again doesn't take a new code. */
  const options = useRef<PublicKeyCredentialCreationOptionsJSON>(undefined);

  const add = async (form: FormData): Promise<FormState> => {
    if (!options.current) {
      const asked = await startPasskeyAction(form);
      if ('error' in asked) return asked;
      options.current = asked;
    }
    let answer;
    try {
      answer = await startRegistration({ optionsJSON: options.current });
    } catch (err) {
      return { error: (err as Error).name === 'InvalidStateError' ? 'This device already has a passkey for your mail.' : 'No passkey was made. Press the button to try again.' };
    }
    options.current = undefined;
    return addPasskeyAction(answer);
  };

  return (
    <Dialog open={open} onOpenChange={(to) => { options.current = undefined; setOpen(to); }}>
      <DialogTrigger asChild><Button type="button" variant="outline" className="justify-self-start max-md:h-10">Add a passkey</Button></DialogTrigger>
      <DialogContent className={BOX}>
        <DialogHeader><DialogTitle>Add a passkey</DialogTitle><DialogDescription>First show that it&apos;s you. Then your device asks for your fingerprint, face or screen lock.</DialogDescription></DialogHeader>
        <Form action={add} yes="Continue" busy="Waiting for your device…" done="Passkey added. Use it the next time you sign in." onDone={() => { setOpen(false); router.refresh(); }}>
          <Known code={askCode ? 'Code from your authenticator app' : undefined} />
        </Form>
      </DialogContent>
    </Dialog>
  );
}
