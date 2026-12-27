import type { Metadata } from 'next';
import { Notifications } from '@/components/settings/Choices';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';
import { DEMO } from '@/lib/config';

export const metadata: Metadata = { title: 'Notifications' };

export default async function NotificationsPage() {
  await requireUser();
  return <SettingsPage slug="notifications"><Notifications installable={!DEMO} /></SettingsPage>;
}
