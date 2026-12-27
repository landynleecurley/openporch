import { tick } from '@/lib/automatic';
import { DEMO } from '@/lib/config';
import { fromCloudflare, getSettings, saveTick } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called every minute by the Cloudflare Worker's timer. */
export async function POST(request: Request) {
  if (DEMO) return Response.json({ error: 'Not in the demo' }, { status: 404 });
  if (!fromCloudflare(request, await getSettings())) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  await saveTick();
  await tick();
  return Response.json({ ok: true });
}
