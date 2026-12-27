import type { Metadata } from 'next';
import { Signatures } from '@/components/settings/Signatures';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Signatures' };

export default async function SignaturesPage() {
  await requireUser();
  return <SettingsPage slug="signatures"><Signatures /></SettingsPage>;
}
