'use client';

import { useId, useState, useSyncExternalStore } from 'react';
import { savePrefsAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger } from '@/components/ui/dialog';
import { FieldLabel } from '@/components/ui/field';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Switch } from '@/components/ui/switch';
import { APP_NAME } from '@/lib/brand';
import type { Prefs } from '@/lib/types';
import { cn } from '@/lib/utils';
import { NOTIFY, wantsNotifications } from '../AutoRefresh';
import { InstallChoice } from '../InstallApp';
import { useMail } from '../Mail';
import { Section } from '../Section';
import { ShortcutList } from '../Shortcuts';
import { Row, Rows } from './Page';

const never = () => () => {};

/** Each choice is saved as soon as it's made, and goes back when that fails. */
function useChoices() {
  const mail = useMail();
  const [made, setMade] = useState<Partial<Prefs>>({});
  const save = async (change: Partial<Prefs>) => {
    setMade((m) => ({ ...m, ...change }));
    const result = await savePrefsAction(change).catch(() => ({ error: "That didn't save. Try again." }));
    if (result) setMade((m) => Object.fromEntries(Object.entries(m).filter(([key]) => !(key in change))));
    mail.toast(result ? { text: result.error, bad: true } : { text: 'Saved.', seconds: 2 });
  };
  const prefs = { ...mail.prefs, ...made };
  const toggle = (id: string, key: 'shortcuts' | 'pictures' | 'tabs' | 'spamCheck') => <Switch id={id} checked={prefs[key]} onCheckedChange={(on) => void save({ [key]: on })} />;
  const pick = (id: string, value: number | boolean, options: [number | boolean, string][], onPick: (value: string) => void) => (
    <NativeSelect id={id} value={String(value)} onChange={(e) => onPick(e.target.value)}>{options.map(([v, text]) => <NativeSelectOption key={String(v)} value={String(v)}>{text}</NativeSelectOption>)}</NativeSelect>
  );
  return { prefs, save, toggle, pick };
}

/** The colors of the page, the sidebar, text and buttons, as in globals.css. */
const LOOKS = {
  light: ['#fffefb', '#f1f0ea', '#1d1f1c', '#17543f'], dark: ['#1d201c', '#151714', '#eceae1', '#8fd0b2'],
  current: ['var(--background)', 'var(--sidebar)', 'var(--foreground)', 'var(--primary)'],
};

/** Your mail, very small. */
function Mini({ look, compact, className }: { look: keyof typeof LOOKS; compact?: boolean; className?: string }) {
  const [page, side, ink, green] = LOOKS[look];
  return (
    <span aria-hidden className={cn('flex h-24 w-full overflow-hidden', className)} style={{ background: page }}>
      <span className="grid w-1/4 content-start gap-1.5 p-2" style={{ background: side }}>
        <span className="mb-0.5 h-2 rounded-xs" style={{ background: green }} />
        {[80, 60, 70].map((w) => <span key={w} className="h-1 rounded-full opacity-35" style={{ width: `${w}%`, background: ink }} />)}
      </span>
      <span className={cn('grid flex-1 content-start overflow-hidden px-2.5', compact ? 'pt-0.5' : 'pt-1')}>
        {[70, 85, 60, 75, 80, 65].map((w, i) => (
          <span key={w} className={cn('grid gap-1', compact ? 'py-1.25' : 'py-2.25')} style={{ boxShadow: `0 1px 0 color-mix(in srgb, ${ink} 14%, transparent)` }}>
            <span className="h-1 rounded-full" style={{ width: `${w / 2}%`, background: ink, opacity: i < 2 ? 0.9 : 0.45 }} />
            {!compact && <span className="h-1 rounded-full opacity-25" style={{ width: `${w}%`, background: ink }} />}
          </span>
        ))}
      </span>
    </span>
  );
}

function Cards<T extends string>({ label, value, onPick, options }: { label: string; value: T; onPick: (v: T) => void; options: [T, string, React.ReactNode][] }) {
  const id = useId();
  return (
    <RadioGroup aria-label={label} value={value} onValueChange={(v) => onPick(v as T)} className="auto-cols-fr grid-flow-col">
      {options.map(([v, name, picture]) => (
        <FieldLabel key={v} htmlFor={`${id}${v}`} className="w-full flex-col gap-0 overflow-hidden rounded-lg border bg-transparent! hover:border-input has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50 has-data-[state=checked]:border-primary has-data-[state=checked]:ring-1 has-data-[state=checked]:ring-primary">
          <span className="relative block w-full border-b">{picture}</span>
          <span className="flex w-full items-center gap-2 px-3 py-2.5 max-sm:flex-col max-sm:px-1"><RadioGroupItem id={`${id}${v}`} value={v} className="focus-visible:ring-0" />{name}</span>
        </FieldLabel>
      ))}
    </RadioGroup>
  );
}

export function Appearance() {
  const { prefs, save } = useChoices();
  return (
    <>
      <Section id="theme" title="Theme" about="Automatic is light or dark like this device.">
        <Cards label="Theme" value={prefs.theme} onPick={(theme) => void save({ theme })} options={[
          ['system', 'Automatic', <><Mini key="light" look="light" /><Mini key="dark" look="dark" className="absolute inset-0 [clip-path:polygon(100%_0,100%_100%,0_100%)]" /></>],
          ['light', 'Light', <Mini key="light" look="light" />], ['dark', 'Dark', <Mini key="dark" look="dark" />],
        ]} />
      </Section>
      <Section id="spacing" title="List spacing" about="Compact fits more on the screen.">
        <Cards label="List spacing" value={prefs.density} onPick={(density) => void save({ density })} options={[
          ['comfortable', 'Comfortable', <Mini key="comfortable" look="current" />], ['compact', 'Compact', <Mini key="compact" look="current" compact />],
        ]} />
      </Section>
    </>
  );
}

export function Reading() {
  const { prefs, save, toggle, pick } = useChoices();
  return (
    <Rows>
      <Row id="pictures" name="Show pictures automatically" about="Never in spam or suspicious emails. A picture can tell its sender that you opened the email.">{(id) => toggle(id, 'pictures')}</Row>
      <Row id="newsletters" name="Keep newsletters apart" about="Mail from mailing lists gets its own tab in the inbox.">{(id) => toggle(id, 'tabs')}</Row>
      <Row id="next" name="After archiving or deleting" about="Where you go when the conversation you had open is dealt with.">
        {(id) => pick(id, prefs.next, [[false, 'Back to the list'], [true, 'Next conversation']], (v) => void save({ next: v === 'true' }))}
      </Row>
      <Row id="shortcuts" name="Keyboard shortcuts" about={<>Get through your mail without the mouse. <Dialog><DialogTrigger asChild><button type="button" className="rounded-sm font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring">See them all</button></DialogTrigger><ShortcutList /></Dialog></>}>{(id) => toggle(id, 'shortcuts')}</Row>
    </Rows>
  );
}

export function SpamCheck() {
  const { toggle } = useChoices();
  return (
    <Rows>
      <Row id="check" name="Check new mail for spam" about="Likely spam goes to Spam and says why. Doubtful mail stays in your inbox with a warning. People you've written to never go to Spam.">{(id) => toggle(id, 'spamCheck')}</Row>
    </Rows>
  );
}

export function Writing() {
  const { prefs, save, pick } = useChoices();
  return (
    <Rows>
      <Row id="undo" name="Undo send" about="How long you can take an email back after pressing Send.">
        {(id) => pick(id, prefs.undo, [[0, 'Off'], [5, '5 seconds'], [10, '10 seconds'], [20, '20 seconds'], [30, '30 seconds']], (v) => void save({ undo: Number(v) }))}
      </Row>
      <Row id="reply" name="Main reply button" about="When an email went to several people. The other one stays next to it.">
        {(id) => pick(id, prefs.replyAll, [[false, 'Reply'], [true, 'Reply all']], (v) => void save({ replyAll: v === 'true' }))}
      </Row>
      <EmailLinks />
    </Rows>
  );
}

function EmailLinks() {
  const { toast } = useMail();
  const able = useSyncExternalStore(never, () => 'registerProtocolHandler' in navigator, () => true);
  return (
    <Row id="links" name="Email links" about={able ? 'Open email addresses you click on other sites here.' : "This browser can't open email addresses from other sites here."}>
      <Button type="button" variant="outline" size="sm" className="max-md:h-10" disabled={!able} onClick={() => {
        try {
          navigator.registerProtocolHandler('mailto', `${location.origin}/mail/compose?mailto=%s`);
          toast({ text: 'Your browser may ask you to confirm.' });
        } catch {
          toast({ text: "Your browser doesn't allow that here.", bad: true });
        }
      }}>Use {APP_NAME}</Button>
    </Row>
  );
}

export function Notifications({ installable }: { installable: boolean }) {
  const { toast } = useMail();
  const able = useSyncExternalStore(never, () => 'Notification' in window, () => true);
  const saved = useSyncExternalStore(never, wantsNotifications, () => false);
  const [now, setNow] = useState<boolean | null>(null);
  const on = now ?? saved;
  return (
    <Rows>
      <Row id="new-mail" name="New mail notifications" about={able ? `For this browser, while ${APP_NAME} is open in a tab.` : "This browser doesn't offer them."}>
        {(id) => (
          <Switch id={id} disabled={!able} checked={on} onCheckedChange={async (want) => {
            const allowed = !want || (await Notification.requestPermission()) === 'granted';
            try { localStorage.setItem(NOTIFY, want && allowed ? '1' : '0'); } catch { /* Not remembered then. */ }
            setNow(want && allowed);
            if (!allowed) toast({ text: "Your browser is blocking notifications for this site. Allow them in the browser's settings.", bad: true });
          }} />
        )}
      </Row>
      {on && (
        <Row name="Try it" about="Shows one now, so you know what to look for.">
          <Button type="button" variant="outline" size="sm" className="max-md:h-10" onClick={() => {
            try {
              new Notification(APP_NAME, { body: 'This is what new mail looks like.', icon: '/apple-icon.png' });
              toast({ text: "Sent. Nothing there? Check your computer's own notification settings." });
            } catch {
              toast({ text: 'This browser only shows them from an installed app.', bad: true });
            }
          }}>Show one</Button>
        </Row>
      )}
      {installable ? <InstallChoice /> : <Row id="home-screen" name="Home screen" about="You can put your own copy on your phone's home screen. It then opens full screen, like your other apps." />}
    </Rows>
  );
}
