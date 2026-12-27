import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { OpenWriter } from '@/components/OpenWriter';
import { requireUser } from '@/lib/auth';
import { textToHtml } from '@/lib/html';
import { getSettings } from '@/lib/settings';
import { parseMailto } from '@/lib/text';

export const metadata: Metadata = { title: 'New email' };

/** `?mailto=` is what a browser opens when OpenPorch handles email links. */
export default async function ComposePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  if ((await getSettings()).addresses.length === 0) redirect('/mail/settings/profile');
  const { mailto } = await searchParams;
  const asked = typeof mailto === 'string' ? parseMailto(mailto.slice(0, 20_000)) : null;
  const start = asked && { to: asked.to, cc: asked.cc, bcc: asked.bcc, subject: asked.subject, ...(asked.body && { html: textToHtml(asked.body) }) };
  return <OpenWriter start={start ?? {}} />;
}
