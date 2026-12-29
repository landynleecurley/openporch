import type { Metadata } from 'next';
import { SettingsPage } from '@/components/settings/Page';
import { Photo } from '@/components/settings/Photo';
import { Profile } from '@/components/settings/Profile';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';

export const metadata: Metadata = { title: 'Profile and addresses' };

export default async function ProfilePage() {
  await requireUser();
  const { name, addresses } = await getSettings();
  return <SettingsPage slug="profile"><Photo /><Profile name={name} addresses={addresses} /></SettingsPage>;
}
