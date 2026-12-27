import type { Code } from '@/lib/auth';
import { CopyButton } from './CopyButton';

/** The QR code for an authenticator app, and the same thing for when it can't be scanned. */
export function Scan({ code }: { code: Code }) {
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      {/* eslint-disable-next-line @next/next/no-img-element -- drawn for this visit only */}
      <img src={code.qr} alt="QR code for your authenticator app" width={168} height={168} className="size-42 rounded-md border bg-white" />
      <div className="grid flex-1 basis-56 justify-items-start gap-3 text-sm/relaxed text-muted-foreground">
        <p>Any authenticator app works, including the one in your phone&apos;s password manager.</p>
        <p>On that phone right now? <a href={code.link} className="font-medium text-primary underline underline-offset-4">Open it there</a>, or type this key in:</p>
        <code className="font-mono text-[13px] tracking-wide text-foreground wrap-anywhere">{code.secret.match(/.{4}/g)?.join(' ')}</code>
        <CopyButton text={code.secret}>Copy the key</CopyButton>
      </div>
    </div>
  );
}
