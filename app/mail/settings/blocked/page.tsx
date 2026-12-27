import type { Metadata } from 'next';
import { Blocked } from '@/components/settings/Blocked';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';
import { getSpamSenders } from '@/lib/rules';

export const metadata: Metadata = { title: 'Blocked senders' };

export default async function BlockedPage() {
  await requireUser();
  return <SettingsPage slug="blocked"><Blocked blocked={await getSpamSenders()} /></SettingsPage>;
}
