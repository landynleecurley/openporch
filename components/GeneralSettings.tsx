'use client';

import { useId, useState, useSyncExternalStore } from 'react';
import { savePrefsAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import type { Prefs } from '@/lib/types';
import { NOTIFY, wantsNotifications } from './AutoRefresh';
import { InstallChoice } from './InstallApp';
import { useMail } from './Mail';

const never = () => () => {};

function Choice({ name, about, children }: { name: string; about: string; children: (id: string) => React.ReactNode }) {
  const id = useId();
  return (
    <Field orientation="horizontal">
      <FieldContent><FieldLabel htmlFor={id}>{name}</FieldLabel><FieldDescription>{about}</FieldDescription></FieldContent>
      {children(id)}
    </Field>
  );
}

/** Each choice is saved as soon as it's made. */
export function GeneralSettings({ installable }: { installable: boolean }) {
  const { prefs, toast } = useMail();
  const save = async (change: Partial<Prefs>) => {
    const result = await savePrefsAction(change).catch(() => ({ error: "That didn't save. Try again." }));
    toast(result ? { text: result.error, bad: true } : { text: 'Saved.', seconds: 2 });
  };
  const choice = (name: string, about: string, value: string | number, options: [string | number, string][], onPick: (v: string) => void) => (
    <Choice name={name} about={about}>
      {(id) => <NativeSelect id={id} defaultValue={value} onChange={(e) => onPick(e.target.value)}>{options.map(([v, text]) => <NativeSelectOption key={v} value={v}>{text}</NativeSelectOption>)}</NativeSelect>}
    </Choice>
  );
  const tick = (key: 'shortcuts' | 'pictures' | 'tabs', name: string, about: string) => (
    <Choice name={name} about={about}>{(id) => <Switch id={id} defaultChecked={prefs[key]} onCheckedChange={(on) => void save({ [key]: on })} />}</Choice>
  );

  return (
    <Card><CardContent><FieldGroup>
      {choice('Undo send', 'How long you can take an email back after pressing Send.', prefs.undo,
        [[0, 'Off'], [5, '5 seconds'], [10, '10 seconds'], [20, '20 seconds'], [30, '30 seconds']], (v) => void save({ undo: Number(v) }))}
      {choice('Theme', 'Light or dark.', prefs.theme, [['system', 'Same as this device'], ['light', 'Light'], ['dark', 'Dark']], (v) => void save({ theme: v as Prefs['theme'] }))}
      {choice('List spacing', 'Compact fits more on the screen.', prefs.density, [['comfortable', 'Comfortable'], ['compact', 'Compact']], (v) => void save({ density: v as Prefs['density'] }))}
      {tick('tabs', 'Keep newsletters apart', 'Mail from mailing lists gets its own tab in the inbox.')}
      {tick('pictures', 'Show pictures automatically', 'Never in spam or suspicious emails. A picture can tell its sender that you opened the email.')}
      {tick('shortcuts', 'Keyboard shortcuts', 'Get through your mail without the mouse. Press ? to see them all.')}
      <Notifications />
      <EmailLinks />
      {installable && <InstallChoice />}
    </FieldGroup></CardContent></Card>
  );
}

function Notifications() {
  const { toast } = useMail();
  const able = useSyncExternalStore(never, () => 'Notification' in window, () => true);
  const saved = useSyncExternalStore(never, wantsNotifications, () => false);
  const [now, setNow] = useState<boolean | null>(null);
  return (
    <Choice name="New mail notifications" about={able ? 'For this browser, while OpenPorch is open in a tab.' : "This browser doesn't offer them."}>
      {(id) => (
        <Switch id={id} disabled={!able} checked={now ?? saved} onCheckedChange={async (want) => {
          const allowed = !want || (await Notification.requestPermission()) === 'granted';
          try { localStorage.setItem(NOTIFY, want && allowed ? '1' : '0'); } catch { /* Not remembered then. */ }
          setNow(want && allowed);
          if (!allowed) toast({ text: "Your browser is blocking notifications for this site. Allow them in the browser's settings.", bad: true });
        }} />
      )}
    </Choice>
  );
}

function EmailLinks() {
  const { toast } = useMail();
  const able = useSyncExternalStore(never, () => 'registerProtocolHandler' in navigator, () => true);
  if (!able) return null;
  return (
    <Field orientation="horizontal">
      <FieldContent><FieldTitle>Email links</FieldTitle><FieldDescription>Open email addresses you click on other sites here.</FieldDescription></FieldContent>
      <Button type="button" variant="outline" size="sm" onClick={() => {
        try {
          navigator.registerProtocolHandler('mailto', `${location.origin}/mail/compose?mailto=%s`);
          toast({ text: 'Your browser may ask you to confirm.' });
        } catch {
          toast({ text: "Your browser doesn't allow that here.", bad: true });
        }
      }}>Use OpenPorch</Button>
    </Field>
  );
}
