import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { LoginHelp } from '@/components/LoginHelp';
import { Logo } from '@/components/Logo';
import { SignIn } from '@/components/SignIn';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { getOwner, isSignedIn } from '@/lib/auth';
import { DEMO, installable } from '@/lib/config';
import { hasDatabase } from '@/lib/db';
import { mailPath } from '@/lib/links';
import { hasPasskey } from '@/lib/passkeys';
import { getSettings } from '@/lib/settings';

export const metadata: Metadata = { title: 'Sign in', ...installable };

export default async function LoginPage({ searchParams }: PageProps<'/login'>) {
  if (!hasDatabase()) redirect('/setup');
  // The page they opened, which proxy.ts puts in the address.
  const to = mailPath((await searchParams).next);
  if (await isSignedIn()) redirect(to);
  if (DEMO) redirect('/demo');
  const owner = await getOwner();
  if (!owner) redirect('/setup');
  // The demo is a copy of its own, so visitors never touch this mailbox.
  const demo = process.env.DEMO_URL;
  const logo = <Logo own={(await getSettings()).logo} size={36} />;
  const text = 'rounded-sm underline underline-offset-3 outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50';
  return (
    <main className="flex min-h-dvh flex-col items-center gap-7 bg-sidebar px-4 pt-[max(2.5rem,14dvh)] pb-10">
      {demo ? <Link href="/" className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50">{logo}</Link> : logo}
      <Card className="w-full max-w-100 gap-5 sm:py-8">
        <CardHeader className="sm:px-8"><CardTitle><h1 className="text-xl tracking-tight">Sign in to your mail</h1></CardTitle></CardHeader>
        <CardContent className="grid gap-5 sm:px-8">
          <SignIn passkey={await hasPasskey()} askCode={!!owner.secret || owner.made === 'setup' || !!process.env.VERCEL} to={to} />
          <LoginHelp vercel={!!process.env.VERCEL} />
        </CardContent>
      </Card>
      {demo && <p className="text-center text-sm text-muted-foreground">Not your mailbox? <a href={demo} className={text}>Try the demo</a></p>}
    </main>
  );
}
