import { isKnown } from '@/lib/auth';
import { changeMark } from '@/lib/changes';
import { DEMO } from '@/lib/config';

/** Asked every few seconds by an open mailbox. It fetches the mail again when the answer changes. */
export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store' };
  if (DEMO || !(await isKnown())) return new Response(null, { status: 401, headers });
  return new Response(await changeMark(), { headers });
}
