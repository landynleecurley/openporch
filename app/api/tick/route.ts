import { tick } from '@/lib/automatic';
import { mailChanged } from '@/lib/changes';
import { DEMO } from '@/lib/config';
import { fromCloudflare, getSettings, saveTick } from '@/lib/settings';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

/** Called every half hour by the Cloudflare Worker's timer. */
export async function POST(request: Request) {
  if (DEMO) return Response.json({ error: 'Not in the demo' }, { status: 404 });
  if (!fromCloudflare(request, await getSettings())) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  await saveTick();
  await tick();
  // Scheduled mail may have gone out, and snoozed mail come back.
  mailChanged();
  return Response.json({ ok: true });
}
