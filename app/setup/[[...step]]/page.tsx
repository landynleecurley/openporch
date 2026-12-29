import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { Claim } from '@/components/Claim';
import { ClockProvider } from '@/components/Clock';
import { CopyBox, Do, Go, Status, Todo } from '@/components/Guide';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getOwner, isSignedIn, settingsKey } from '@/lib/auth';
import { APP_NAME } from '@/lib/brand';
import { getClock } from '@/lib/clock';
import { DEMO } from '@/lib/config';
import { newSettingsKey } from '@/lib/credentials';
import { hasDatabase } from '@/lib/db';
import { STEPS, type Step, getProgress } from '@/lib/setup';
import { cn } from '@/lib/utils';
import { SCREENS } from './screens';

export const metadata: Metadata = { title: 'Set up' };
export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ step?: string[] }>; searchParams: Promise<{ domain?: string | string[] }> };

export default async function SetupPage({ params, searchParams }: Props) {
  if (DEMO) redirect('/mail');
  const { step: [slug, ...rest] = [] } = await params;
  if (!hasDatabase()) return <NoDatabase />;
  if (!(await getOwner())) {
    if (slug) redirect('/setup');
    return settingsKey() === 'ok' ? <First /> : <NoKey short={settingsKey() === 'short'} />;
  }
  if (!(await isSignedIn())) redirect('/login');

  const { domain: wanted } = await searchParams;
  const progress = await getProgress(typeof wanted === 'string' ? wanted : undefined);
  const { domain, domains, done, settings } = progress;
  const link = (to: Step | '', d = domain) => `/setup${to && `/${to}`}${d && d !== domains[0] ? `?domain=${encodeURIComponent(d)}` : ''}`;
  // Picks up where you left off.
  if (!slug) redirect(link(STEPS.find((s) => !done[s.slug])?.slug ?? 'test'));
  const at = STEPS.findIndex((s) => s.slug === slug);
  if (at < 0 || rest.length > 0) notFound();
  // Everything after the first step is about a domain.
  if (!domain && at > 0) redirect('/setup/addresses');

  const step = STEPS[at].slug;
  const Screen = SCREENS[step];
  const next = STEPS[at + 1]?.slug;
  // Nothing can tell from here whether this one is done, so don't call going on skipping.
  const sure = done[step] || step === 'delivery';
  const leave = done.test ? 'Back to your mail' : 'Finish later';
  return (
    <div data-theme={settings.prefs.theme} className="min-h-dvh bg-background lg:grid lg:grid-cols-[18rem_minmax(0,1fr)]">
      <aside className="border-b bg-sidebar px-5 py-4 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0 lg:p-6">
        <div className="flex items-center justify-between gap-4">
          <Logo own={settings.logo} size={26} />
          {domain && <Button asChild variant="ghost" size="sm" className="lg:hidden"><Link href="/mail">{leave}</Link></Button>}
        </div>
        <nav aria-label="Setup steps" className="mt-4 lg:mt-9">
          <p className="mb-2 text-sm lg:hidden"><b className="font-semibold">Step {at + 2} of {STEPS.length + 1}</b> <span className="text-muted-foreground">{STEPS[at].name}</span></p>
          <ol className="flex gap-1.5 lg:grid lg:gap-1">
            <StepLink name="Your sign-in" done />
            {STEPS.map((s, i) => <StepLink key={s.slug} name={s.name} href={domain || i === 0 ? link(s.slug) : undefined} done={done[s.slug]} current={i === at} />)}
          </ol>
        </nav>
        {domains.length > 1 && (
          <nav aria-label="Domains" className="mt-4 flex flex-wrap items-center gap-1.5 text-sm lg:mt-8 lg:grid lg:gap-1">
            <p className="text-muted-foreground lg:px-2.5">Setting up</p>
            {domains.map((d) => (
              <Link key={d} href={link(step, d)} prefetch={false} aria-current={d === domain ? 'true' : undefined}
                className="rounded-md px-2.5 py-1.5 wrap-anywhere text-muted-foreground outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-[current]:bg-sidebar-accent aria-[current]:font-medium aria-[current]:text-foreground">{d}</Link>
            ))}
          </nav>
        )}
        {domain && <Button asChild variant="ghost" className="mt-auto justify-start text-muted-foreground max-lg:hidden"><Link href="/mail"><ArrowLeft />{leave}</Link></Button>}
      </aside>
      <main className="mx-auto w-full max-w-2xl px-5 pt-8 pb-16 sm:px-8 lg:pt-16 lg:pb-24">
        <ClockProvider first={await getClock()}><Screen {...progress} domain={domain ?? ''} link={link} /></ClockProvider>
        {step !== 'addresses' && (
          <div className="mt-12 flex items-center justify-between gap-3 border-t pt-6 max-sm:*:h-11">
            <Button asChild variant="ghost"><Link href={link(STEPS[at - 1].slug)} prefetch={false}>Back</Link></Button>
            {next
              ? <Button asChild variant={sure ? 'default' : 'outline'}><Link href={link(next)} prefetch={false}>{sure ? 'Continue' : 'Skip for now'}</Link></Button>
              : <Button asChild variant={done.test ? 'default' : 'outline'}><Link href="/mail">Open your inbox</Link></Button>}
          </div>
        )}
      </main>
    </div>
  );
}

function StepLink({ name, href, done, current }: { name: string; href?: string; done?: boolean; current?: boolean }) {
  const inside = (
    <>
      {/* On phones the steps are only a bar. */}
      <span aria-hidden className={cn('block h-1.5 rounded-full bg-border lg:hidden', done && 'bg-primary/45', current && 'bg-primary')} />
      <span aria-hidden className={cn('grid size-5 shrink-0 place-items-center rounded-full border border-input max-lg:hidden', current && 'border-primary', done && 'border-primary bg-primary text-primary-foreground')}>{done && <Check className="size-3" strokeWidth={3} />}</span>
      <span className="max-lg:sr-only">{name}</span>
      {done && <span className="sr-only">, done</span>}
    </>
  );
  const look = 'block rounded-md outline-none max-lg:py-2.5 lg:flex lg:items-center lg:gap-3 lg:px-2.5 lg:py-2 lg:text-sm';
  return (
    <li className="max-lg:flex-1">
      {href
        ? <Link href={href} prefetch={false} aria-current={current ? 'step' : undefined} className={cn(look, 'text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring aria-[current]:font-semibold aria-[current]:text-foreground lg:hover:bg-sidebar-accent lg:aria-[current]:bg-sidebar-accent')}>{inside}</Link>
        : <span className={cn(look, 'text-muted-foreground')}>{inside}</span>}
    </li>
  );
}

/** Before there is anyone to sign in. */
function Door({ title, about, children }: { title: string; about: React.ReactNode; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh content-start justify-items-center gap-6 bg-sidebar px-4 py-10 sm:content-center">
      <Logo own={null} size={36} />
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle><h1 className="text-xl">{title}</h1></CardTitle>
          <CardDescription className="text-[0.9375rem]/relaxed">{about}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6">{children}</CardContent>
      </Card>
    </main>
  );
}

const First = () => (
  <Door title={`Welcome to ${APP_NAME}`} about="First make this copy yours. After that, a guide takes you through connecting your domain, one step at a time.">
    <Claim />
  </Door>
);

const NoDatabase = () => (
  <Door title="Add a database first" about="This is where your mail is kept. The app is running, but it has nowhere to save anything yet.">
    <Todo>
      <Do title="Create it in Vercel">
        <p>Open this project in Vercel, go to <b>Storage</b> and create a <b>Neon</b> database. Connect it to this project. The free plan is enough to start.</p>
        <Go href="https://vercel.com/dashboard">Open Vercel</Go>
      </Do>
      <Do title="Deploy again">
        <p>Under <b>Deployments</b>, open the menu next to the newest one and choose <b>Redeploy</b>. Then reload this page.</p>
      </Do>
    </Todo>
    <Status is="note" title="DATABASE_URL isn't set">Already have a Neon database? Add its address to the project&apos;s environment variables under that name, then deploy again.</Status>
  </Door>
);

/** Without this value anyone who finds the address could take the copy over. */
const NoKey = ({ short }: { short: boolean }) => (
  <Door title={short ? 'Your SETTINGS_KEY is too short' : 'Add one value first'}
    about={`${short ? 'Someone could guess it, so use a longer one.' : 'SETTINGS_KEY shows that this copy is yours.'} It also encrypts what you save here.`}>
    <Todo>
      <Do title="Copy this one">
        <p>It was made for you just now. Keep it somewhere safe, such as a password manager. You need it again in a minute.</p>
        <CopyBox text={newSettingsKey()} />
      </Do>
      <Do title="Add it where the app runs">
        <p>In Vercel, open the project&apos;s <b>Settings</b>, then <b>Environment Variables</b>. Add it with the name <code>SETTINGS_KEY</code>, and redeploy. On your own computer, put <code>SETTINGS_KEY=</code> and the value in <code>.env.local</code>, then start the app again.</p>
      </Do>
      <Do title="Come back here"><p>Reload this page, and it asks for that value.</p></Do>
    </Todo>
  </Door>
);
