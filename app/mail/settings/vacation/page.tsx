import type { Metadata } from 'next';
import { Vacation } from '@/components/settings/Vacation';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Vacation reply' };

export default async function VacationPage() {
  await requireUser();
  return <SettingsPage slug="vacation"><Vacation /></SettingsPage>;
}
