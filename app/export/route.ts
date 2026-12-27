import { isSignedIn } from '@/lib/auth';
import { toEml, toMbox } from '@/lib/eml';
import { getMessage, listForExport } from '@/lib/mailbox';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

const AT_ONCE = 5;

/** All your mail in one file, or the mail of `?year=`. It's sent while it's being read, so its size doesn't matter. */
export async function GET(request: Request) {
  if (!(await isSignedIn())) return new Response('Sign in first', { status: 401 });
  const year = /^\d{4}$/.exec(new URL(request.url).searchParams.get('year') ?? '')?.[0];
  const ids = await listForExport(year ? Number(year) : null);
  const encoder = new TextEncoder();
  let at = 0;
  const body = new ReadableStream<Uint8Array>({
    async pull(out) {
      while (at < ids.length) {
        const some = await Promise.all(ids.slice(at, at + AT_ONCE).map(getMessage));
        at += AT_ONCE;
        const text = some.map((found) => (found ? toMbox(toEml(found.message, found.files), found.message.fromAddr, found.message.at) : '')).join('');
        // Empty when they were all deleted a moment ago.
        if (text) return out.enqueue(encoder.encode(text));
      }
      out.close();
    },
  });
  return new Response(body, {
    headers: {
      'Content-Type': 'application/mbox', 'Content-Disposition': `attachment; filename="mail${year ? `-${year}` : ''}.mbox"`, 'Cache-Control': 'private, no-store',
    },
  });
}
