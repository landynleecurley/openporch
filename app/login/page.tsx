import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/LoginForm';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { getOwner, isSignedIn } from '@/lib/auth';
import { DEMO, installable } from '@/lib/config';
import { hasDatabase } from '@/lib/db';
import { getSettings } from '@/lib/settings';

export const metadata: Metadata = { title: 'Sign in', ...installable };

export default async function LoginPage() {
  if (!hasDatabase()) redirect('/setup');
  if (await isSignedIn()) redirect('/mail');
  if (DEMO) redirect('/demo');
  const owner = await getOwner();
  if (!owner) redirect('/setup');
  // The demo is a copy of its own, so visitors never touch this mailbox.
  const demo = process.env.DEMO_URL;
  const logo = <Logo own={(await getSettings()).logo} size={38} />;
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-6 bg-sidebar p-4">
      {demo ? <Link href="/" className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{logo}</Link> : logo}
      <Card className="w-[min(24rem,calc(100vw-2rem))]">
        <CardHeader>
          <CardTitle><h1 className="text-lg">Sign in to your mail</h1></CardTitle>
          {demo && <CardDescription>This mailbox is private. You can look around a demo instead.</CardDescription>}
        </CardHeader>
        <CardContent><LoginForm askCode={!!owner.secret || owner.made === 'setup' || !!process.env.VERCEL} /></CardContent>
        {demo && (
          <CardFooter className="border-t"><Button asChild variant="outline" className="w-full"><a href={demo}>Try the demo</a></Button></CardFooter>
        )}
      </Card>
    </main>
  );
}
