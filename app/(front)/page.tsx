import type { Metadata, Viewport } from 'next';
import { redirect } from 'next/navigation';
import { Landing } from '@/components/Landing';
import { isSignedIn } from '@/lib/auth';
import { APP_NAME } from '@/lib/brand';
import { DEMO } from '@/lib/config';

const title = `${APP_NAME}: open source email for your own domain`;
const description = 'A full mail app for your own domain. Run it on your own accounts, or try the demo without signing up.';
export const metadata: Metadata = {
  title: { absolute: title }, description, robots: { index: true },
  openGraph: { title, description, siteName: APP_NAME, type: 'website' },
  twitter: { card: 'summary_large_image' },
};

// The page is always light, so the browser's bar is too.
export const viewport: Viewport = { themeColor: '#f1f0ea' };

// Who is asking decides, so it can't be settled while building.
export const dynamic = 'force-dynamic';

/**
 * Visitors get the landing page when there is a demo to send them to. A private copy goes straight to the mail.
 * The demo shows it too when OWNER_URL says where its owner signs in.
 */
export default async function Home() {
  const owner = process.env.OWNER_URL?.replace(/\/+$/, '');
  if (DEMO && owner) return <Landing demo="/demo" signIn={`${owner}/login`} />;
  const demo = process.env.DEMO_URL;
  if (DEMO || !demo || (await isSignedIn())) redirect('/mail/inbox');
  return <Landing demo={demo} />;
}
