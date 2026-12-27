import { isSignedIn } from '@/lib/auth';
import { addFilePiece, getDraftFile } from '@/lib/drafts';
import { shownType } from '@/lib/files';
import { isId } from '@/lib/mailbox';
import { UPLOAD_PIECE, clean, oneLine } from '@/lib/text';

type Context = { params: Promise<{ id: string }> };

/** A picture inside the text you're writing. */
export async function GET(_: Request, { params }: Context) {
  if (!(await isSignedIn())) return new Response('Sign in first', { status: 401 });
  const { id } = await params;
  const file = isId(id) ? await getDraftFile(id) : null;
  const type = file && shownType(file.type, file.name);
  if (!file || !type?.startsWith('image/')) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(file.data), {
    headers: { 'Content-Type': type, 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'Cache-Control': 'private, max-age=86400' },
  });
}

/** One piece of a file being attached. Only this app's own pages can send a PUT with the session. */
export async function PUT(request: Request, { params }: Context) {
  if (!(await isSignedIn())) return new Response('Sign in first', { status: 401 });
  const { id } = await params;
  const q = new URL(request.url).searchParams;
  const at = Number(q.get('at'));
  const piece = Buffer.from(await request.arrayBuffer());
  const draftId = q.get('draft');
  if (!isId(id) || !isId(draftId) || !Number.isInteger(at) || at < 0 || piece.length > UPLOAD_PIECE) {
    return new Response('Bad request', { status: 400 });
  }
  const saved = await addFilePiece({
    id, draftId, at, inline: q.has('inline'),
    name: oneLine(clean(q.get('name'))).slice(0, 200) || 'attachment',
    type: clean(q.get('type')).slice(0, 200) || 'application/octet-stream',
  }, piece);
  return new Response(null, { status: saved ? 204 : 409 });
}
