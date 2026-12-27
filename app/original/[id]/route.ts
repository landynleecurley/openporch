import { isSignedIn } from '@/lib/auth';
import { toEml } from '@/lib/eml';
import { getMessage } from '@/lib/mailbox';

/** An email's source. `?download` saves it as a file, otherwise it's shown without its attachments. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSignedIn())) return new Response('Sign in first', { status: 401 });
  const found = await getMessage((await params).id);
  if (!found) return new Response('Not found', { status: 404 });
  const { message, files } = found;
  const safe = { 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'private, no-store' };
  if (new URL(request.url).searchParams.has('download')) {
    const name = encodeURIComponent(`${message.subject.slice(0, 80) || 'email'}.eml`);
    return new Response(toEml(message, files), {
      headers: { ...safe, 'Content-Type': 'message/rfc822', 'Content-Disposition': `attachment; filename*=UTF-8''${name}` },
    });
  }
  const listed = files.map((f) => `[Attachment: ${f.name}, ${f.type}]`).join('\n');
  const source = [
    message.headers ?? '(The headers of this email were not kept.)', message.text,
    message.html && `HTML version:\n\n${message.html}`, listed,
  ].filter(Boolean).join('\n\n----------------------------------------\n\n');
  return new Response(source, { headers: { ...safe, 'Content-Type': 'text/plain; charset=utf-8' } });
}
