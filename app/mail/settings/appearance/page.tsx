import type { Metadata } from 'next';
import { Appearance } from '@/components/settings/Choices';
import { LogoField } from '@/components/settings/LogoField';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';

export const metadata: Metadata = { title: 'Appearance' };

export default async function AppearancePage() {
  await requireUser();
  const { logo } = await getSettings();
  return <SettingsPage slug="appearance"><Appearance /><LogoField logo={logo} /></SettingsPage>;
}
