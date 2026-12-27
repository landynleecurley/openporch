import type { Metadata } from 'next';
import { Templates } from '@/components/settings/Templates';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Templates' };

export default async function TemplatesPage() {
  await requireUser();
  return <SettingsPage slug="templates"><Templates /></SettingsPage>;
}
