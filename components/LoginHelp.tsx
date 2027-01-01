import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { SOURCE_URL } from '@/lib/brand';
import { CopyBox } from './Guide';

/** The ways back in. Nobody else can reset this mailbox, so they're all in the owner's hands. */
export function LoginHelp({ vercel }: { vercel: boolean }) {
  return (
    <Dialog>
      <DialogTrigger asChild><Button type="button" variant="link" size="sm" className="justify-self-center text-muted-foreground max-sm:h-10">Can&apos;t sign in?</Button></DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] gap-6 overflow-y-auto text-sm/relaxed sm:max-w-lg">
        <DialogHeader><DialogTitle>Getting back in</DialogTitle><DialogDescription>Only the owner of this mailbox can do this.</DialogDescription></DialogHeader>
        <section className="grid gap-1.5">
          <h3 className="font-medium">Your passkey doesn&apos;t work</h3>
          <p className="text-muted-foreground">It only works where it&apos;s saved: on one device, or on every device that shares your password manager. Sign in with your password and code instead, then add a passkey for this device in Settings.</p>
        </section>
        <section className="grid gap-1.5">
          <h3 className="font-medium">Your code isn&apos;t accepted</h3>
          <p className="text-muted-foreground">Wait for the next one, and check that your phone sets its clock by itself. Codes stop working when it runs ahead or behind.</p>
        </section>
        <section className="grid gap-3">
          <h3 className="-mb-1.5 font-medium">You lost your password or your phone</h3>
          <p className="text-muted-foreground">On a computer, open the folder with your copy&apos;s code and run this. It asks for a new password and shows a new code to scan. {vercel ? 'Then deploy again.' : 'Set the values it prints where the app runs, then start it again.'} Your mail stays as it is.</p>
          <CopyBox text={vercel ? 'npm run password -- --vercel' : 'npm run password'} />
          <a href={`${SOURCE_URL}#if-you-cant-sign-in`} target="_blank" rel="noopener" className="justify-self-start underline underline-offset-3">Every step, from the start</a>
        </section>
      </DialogContent>
    </Dialog>
  );
}
