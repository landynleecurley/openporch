'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { EllipsisVertical, Share, SquarePlus } from 'lucide-react';
import { savePrefsAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldContent, FieldDescription, FieldTitle } from '@/components/ui/field';
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { APP_NAME } from '@/lib/brand';
import { type Way, canInstall, install, isInstalled, isPhone, isShown, show, subscribe, way } from './install';
import { useMail } from './Mail';

const no = () => false;

const STEPS: Record<Exclude<Way, 'offer'>, [what: React.ReactNode, more?: string][]> = {
  iphone: [
    [<>Tap <Share /> <b>Share</b> in your browser.</>, "Don't see it? Tap ••• first."],
    [<>Scroll down to <SquarePlus /> <b>Add to Home Screen</b>.</>],
    [<>Tap <b>Add</b>, then open {APP_NAME} from your home screen.</>, 'You may have to sign in once more there.'],
  ],
  menu: [
    [<>Open your browser&apos;s menu <EllipsisVertical />.</>],
    [<>Tap <b>Add to Home screen</b> or <b>Install app</b>.</>],
  ],
};

/** The first time you sign in on a phone, offers to put the app on the home screen. Never again after that. */
export function InstallApp() {
  const { writing, prefs: { askedInstall } } = useMail();
  const open = useSyncExternalStore(subscribe, isShown, no);
  const how = useSyncExternalStore(subscribe, way, () => 'menu' as const);

  useEffect(() => {
    if (askedInstall || !isPhone() || isInstalled()) return;
    show(true);
    // Remembered as soon as it's seen, however it's closed.
    void savePrefsAction({ askedInstall: true }).catch(() => {});
  }, [askedInstall]);

  return (
    <Sheet open={open && writing.length === 0} onOpenChange={show}>
      <SheetContent side="bottom" className="mx-auto max-w-lg gap-0 rounded-t-2xl px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
        <SheetHeader className="flex-row items-center gap-4 pr-12">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon-192.png" alt="" width={56} height={56} className="size-14 shrink-0" />
          <div className="grid gap-1">
            <SheetTitle className="text-lg/tight">Add {APP_NAME} to your home screen</SheetTitle>
            <SheetDescription>It opens full screen, like your other apps.</SheetDescription>
          </div>
        </SheetHeader>
        {how !== 'offer' && (
          <ol className="grid gap-4 px-4 pt-2 pb-3">
            {STEPS[how].map(([what, more], i) => (
              <li key={i} className="grid grid-cols-[1.75rem_1fr] gap-x-3 [&_b]:font-semibold [&_svg]:mx-0.5 [&_svg]:inline [&_svg]:size-[1.15em] [&_svg]:align-[-0.2em] [&_svg]:text-primary">
                <span aria-hidden className="grid size-7 place-items-center rounded-full bg-accent text-sm font-semibold text-accent-foreground">{i + 1}</span>
                <span className="pt-0.5">{what}{more && <small className="block text-sm text-muted-foreground">{more}</small>}</span>
              </li>
            ))}
          </ol>
        )}
        <SheetFooter className="flex-row *:h-11 *:flex-1">
          <Button variant="outline" onClick={() => show(false)}>Not now</Button>
          {how === 'offer' ? <Button onClick={() => void install()}>Install</Button> : <Button onClick={() => show(false)}>Got it</Button>}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

/** The same thing in Settings, for later. */
export function InstallChoice() {
  const able = useSyncExternalStore(subscribe, canInstall, no);
  const there = useSyncExternalStore(subscribe, isInstalled, no);
  return (
    <Field id="home-screen" orientation="horizontal" className="flex-wrap items-center!">
      <FieldContent className="basis-44"><FieldTitle>Home screen</FieldTitle><FieldDescription>
        {able ? `Open ${APP_NAME} full screen, like your other apps.` : there ? "You're using it from there now." : `Sign in on your phone to add ${APP_NAME} there. It then opens full screen, like your other apps.`}
      </FieldDescription></FieldContent>
      {able && <Button type="button" variant="outline" size="sm" className="max-md:h-10" onClick={() => show(true)}>Add it</Button>}
    </Field>
  );
}
