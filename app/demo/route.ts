import { cookies } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { DEMO } from '@/lib/config';
import { VISITOR, newVisitor } from '@/lib/demo';

export const dynamic = 'force-dynamic';

/** Starts the demo with a fresh mailbox. */
export async function GET() {
  if (!DEMO) notFound();
  (await cookies()).set(VISITOR, newVisitor(), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/',
  });
  redirect('/mail/inbox');
}
