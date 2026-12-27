import type { Metadata } from 'next';
import { WritingSettings } from '@/components/WritingSettings';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Writing settings' };

export default async function WritingPage() {
  await requireUser();
  return <WritingSettings />;
}
