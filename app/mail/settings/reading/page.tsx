import type { Metadata } from 'next';
import { Reading } from '@/components/settings/Choices';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Reading' };

export default async function ReadingPage() {
  await requireUser();
  return <SettingsPage slug="reading"><Reading /></SettingsPage>;
}
