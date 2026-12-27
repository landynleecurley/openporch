import type { Metadata } from 'next';
import { Labels } from '@/components/settings/Labels';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Labels' };

export default async function LabelsPage() {
  await requireUser();
  return <SettingsPage slug="labels"><Labels /></SettingsPage>;
}
