import type { Metadata } from 'next';
import { GeneralSettings } from '@/components/GeneralSettings';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'General settings' };

export default async function GeneralPage() {
  await requireUser();
  return <GeneralSettings />;
}
