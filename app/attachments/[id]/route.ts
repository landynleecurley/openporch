import { isSignedIn } from '@/lib/auth';
import { shownType } from '@/lib/files';
import { getAttachment } from '@/lib/mailbox';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isSignedIn())) return new Response('Sign in first', { status: 401 });
  const file = await getAttachment((await params).id);
  if (!file) return new Response('Not found', { status: 404 });

  // Only types that can't run code here are shown; anything else downloads.
  const shown = new URL(request.url).searchParams.has('download') ? null : shownType(file.type, file.name);
  const headers: Record<string, string> = {
    'Content-Type': shown ?? 'application/octet-stream',
    'Content-Disposition': `${shown ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    // Browsers' PDF viewers don't open in a sandbox.
    'Content-Security-Policy': shown === 'application/pdf' ? "default-src 'none'" : "default-src 'none'; sandbox",
    'Cache-Control': 'private, max-age=3600',
    'Accept-Ranges': 'bytes',
  };

  // Safari only plays video and audio that it can ask for in parts.
  const total = file.data.length;
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(total - Number(range[2]), 0);
    const end = range[1] && range[2] ? Math.min(Number(range[2]), total - 1) : total - 1;
    if (start > end) {
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    }
    return new Response(new Uint8Array(file.data.subarray(start, end + 1)), {
      status: 206,
      headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${total}` },
    });
  }
  return new Response(new Uint8Array(file.data), { headers });
}
