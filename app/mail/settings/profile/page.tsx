import type { Metadata } from 'next';
import { Profile } from '@/components/settings/Profile';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';

export const metadata: Metadata = { title: 'Name and addresses' };

export default async function ProfilePage() {
  await requireUser();
  const { name, addresses, logo } = await getSettings();
  return <SettingsPage slug="profile"><Profile name={name} addresses={addresses} logo={logo} /></SettingsPage>;
}
