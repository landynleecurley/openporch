import 'server-only';
import { cookies, headers } from 'next/headers';
import { type Clock, knownZone, localeFor } from './when';

/** The reader's clock as far as we know it here, so times are already right before the page wakes up. */
export async function getClock(): Promise<Clock> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  return { now: Date.now(), zone: knownZone(jar.get('tz')?.value ?? h.get('x-vercel-ip-timezone')), locale: localeFor(h.get('accept-language')) };
}
