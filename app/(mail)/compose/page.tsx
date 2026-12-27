import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { SendForm } from '@/components/SendForm';
import { requireUser } from '@/lib/auth';
import { getSettings } from '@/lib/settings';

export const metadata: Metadata = { title: 'New email' };

export default async function ComposePage() {
  await requireUser();
  const { addresses } = await getSettings();
  if (addresses.length === 0) redirect('/settings');
  return (
    <main className="writing">
      <div className="bar">
        <Link href="/inbox" className="icon back" aria-label="Back to the inbox">
          <ArrowLeft size={18} aria-hidden />
        </Link>
      </div>
      <h1>New email</h1>
      <SendForm addresses={addresses} from={addresses[0]} />
    </main>
  );
}
