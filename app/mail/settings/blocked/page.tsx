import type { Metadata } from 'next';
import { Blocked } from '@/components/settings/Blocked';
import { SpamCheck } from '@/components/settings/Choices';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';
import { getGoodSenders, getSpamSenders } from '@/lib/rules';

export const metadata: Metadata = { title: 'Spam and blocking' };

export default async function BlockedPage() {
  await requireUser();
  const [blocked, allowed] = await Promise.all([getSpamSenders(), getGoodSenders()]);
  return <SettingsPage slug="blocked"><SpamCheck /><Blocked blocked={blocked} allowed={allowed} /></SettingsPage>;
}
