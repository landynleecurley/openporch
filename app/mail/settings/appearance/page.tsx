import type { Metadata } from 'next';
import { Appearance } from '@/components/settings/Choices';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Appearance' };

export default async function AppearancePage() {
  await requireUser();
  return <SettingsPage slug="appearance"><Appearance /></SettingsPage>;
}
