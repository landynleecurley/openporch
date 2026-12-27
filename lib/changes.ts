import 'server-only';
import { randomUUID } from 'node:crypto';
import { revalidatePath, revalidateTag, unstable_cache } from 'next/cache';

/**
 * A mark that changes whenever the mail does. Open windows ask for it every
 * few seconds, so it's kept in Next's cache: asking the database that often
 * would never let it sleep, and sleeping is what keeps it free.
 */
export const changeMark = unstable_cache(async () => randomUUID(), ['changes'], { tags: ['mail'] });

/** For mail that changes by itself. What you do in the app says so through `revalidatePath`. */
export function mailChanged(): void {
  revalidateTag('mail', { expire: 0 });
  revalidatePath('/', 'layout');
}
