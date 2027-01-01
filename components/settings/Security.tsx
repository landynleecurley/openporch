'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Monitor, Smartphone } from 'lucide-react';
import type { FormState } from '@/app/actions';
import { changeCodeAction, changePasswordAction, endSessionsAction, newCodeAction } from '@/app/mail/settings/actions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import type { Code, Device } from '@/lib/auth';
import { CodeInput } from '../CodeInput';
import { useMail } from '../Mail';
import { PasswordInput } from '../PasswordInput';
import { Scan } from '../Scan';
import { OWNED, Section } from '../Section';
import { Time } from '../Time';
import { useSave } from './Save';

export const BOX = 'max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg';

/** What you signed in with, once more, so nobody can change it on a device you left open. */
export function Known({ password = 'Your password', code }: { password?: string; code?: string }) {
  return (
    <>
      <Field><FieldLabel htmlFor="now-password">{password}</FieldLabel><PasswordInput id="now-password" name="password" autoComplete="current-password" /></Field>
      {code && <Field><FieldLabel htmlFor="now-code">{code}</FieldLabel><CodeInput id="now-code" name="code" /></Field>}
    </>
  );
}

export function Form({ action, done, yes, busy = 'Saving…', onDone, children }: { action: (form: FormData) => Promise<FormState>; done: string; yes: string; busy?: string; onDone: () => void; children: React.ReactNode }) {
  const { save, pending, error } = useSave();
  return (
    <form onSubmit={(e) => {
      e.preventDefault();
      const data = new FormData(e.currentTarget);
      if (!pending) save(() => action(data), { done, then: onDone });
    }}>
      <FieldGroup className="gap-5">
        {children}
        {error && !pending && <FieldError>{error}</FieldError>}
        <DialogFooter><Button type="submit" disabled={pending}>{pending ? busy : yes}</Button></DialogFooter>
      </FieldGroup>
    </form>
  );
}

export function ChangePassword() {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild><Button type="button" variant="outline" size="sm" className="max-md:h-10">Change</Button></DialogTrigger>
      <DialogContent className={BOX}>
        <DialogHeader><DialogTitle>Change your password</DialogTitle><DialogDescription>You stay signed in here. Every other device has to sign in again, and passkeys keep working.</DialogDescription></DialogHeader>
        <Form action={changePasswordAction} yes="Change password" done="Password changed. Other devices are signed out." onDone={() => setOpen(false)}>
          <Known password="Your password now" code="Code from your authenticator app" />
          <Field>
            <FieldLabel htmlFor="new-password">New password</FieldLabel>
            <PasswordInput id="new-password" name="new-password" autoComplete="new-password" minLength={8} what="new password" />
            <FieldDescription>At least 8 characters. Use one you don&apos;t use anywhere else.</FieldDescription>
          </Field>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function ChangeCode() {
  const { toast } = useMail();
  const [code, setCode] = useState<Code | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <Button type="button" variant="outline" size="sm" className="max-md:h-10" disabled={pending} onClick={() => start(async () => {
        try { setCode(await newCodeAction()); } catch { toast({ text: "That didn't work. Try again.", bad: true }); }
      })}>Move</Button>
      <Dialog open={code !== null} onOpenChange={(to) => { if (!to) setCode(null); }}>
        <DialogContent className={BOX}>
          <DialogHeader><DialogTitle>Move to another authenticator app</DialogTitle><DialogDescription>Scan this with the new one. The old one works until you finish.</DialogDescription></DialogHeader>
          {code && (
            <Form action={changeCodeAction} yes="Move" done="Your new authenticator app is set. Other devices are signed out." onDone={() => setCode(null)}>
              <input type="hidden" name="secret" value={code.secret} />
              <Scan code={code} />
              <Field><FieldLabel htmlFor="new-code">Code from the new app</FieldLabel><CodeInput id="new-code" name="new-code" /></Field>
              <Known code="Code from the old app" />
            </Form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

export function Devices({ devices }: { devices: Device[] }) {
  const { toast, confirm } = useMail();
  const router = useRouter();
  const [pending, start] = useTransition();
  const end = (id: string, said: string) => start(async () => {
    try {
      await endSessionsAction(id);
      router.refresh();
      toast({ text: said, seconds: 4 });
    } catch { toast({ text: "That didn't work. Try again.", bad: true }); }
  });
  return (
    <Section id="devices" title="Signed-in devices" about="Don't know one of these? Sign it out and change your password. A device is signed out by itself after 14 days.">
      <ul className={OWNED}>
        {devices.map(({ id, device, place, since, seen, here }) => {
          const Icon = /iPhone|iPad|Android/.test(device) ? Smartphone : Monitor;
          return (
            <li key={id}>
              <Icon className="size-4.5 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 py-1.5 pl-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">{device || 'A device'}{here && <Badge variant="secondary">This device</Badge>}</span>
                <span className="block text-muted-foreground">
                  {[place && <span key="place">{place}</span>, !here && seen !== null && <span key="seen">Last used <Time at={seen} long /></span>, since !== null && <span key="since">Signed in <Time at={since} long /></span>, seen === null && !here && <span key="old">Signed in before this list was kept</span>]
                    .filter(Boolean).flatMap((part, i) => (i > 0 ? [' · ', part] : [part]))}
                </span>
              </span>
              {!here && <Button type="button" variant="ghost" size="sm" disabled={pending} aria-label={`Sign out ${device || 'this device'}`} onClick={() => end(id, 'Signed out there.')}>Sign out</Button>}
            </li>
          );
        })}
      </ul>
      {devices.length > 1 && (
        <Button type="button" variant="outline" className="justify-self-start" disabled={pending} onClick={async () => {
          if (await confirm({ title: 'Sign out everywhere else?', text: 'You stay signed in here.', yes: 'Sign out' })) end('others', 'Signed out everywhere else.');
        }}>Sign out everywhere else</Button>
      )}
    </Section>
  );
}
