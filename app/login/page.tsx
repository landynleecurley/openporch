import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { isSignedIn } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { LoginForm } from '@/components/LoginForm';
import { Logo } from '@/components/Logo';

export const metadata: Metadata = { title: 'Sign in' };

export default async function LoginPage() {
  if (await isSignedIn()) redirect('/inbox');
  return (
    <main className="alone">
      <Logo own={(await getSettings()).logo} size={42} />
      <h1>Sign in to your mail</h1>
      <LoginForm askCode={!!process.env.TOTP_SECRET || !!process.env.VERCEL} />
    </main>
  );
}
