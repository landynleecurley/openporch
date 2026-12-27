import type { Metadata } from 'next';
import { Writing } from '@/components/settings/Choices';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Writing' };

export default async function WritingPage() {
  await requireUser();
  return <SettingsPage slug="writing"><Writing /></SettingsPage>;
}
