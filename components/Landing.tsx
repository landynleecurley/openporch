import Image from 'next/image';
import Link from 'next/link';
import { Database, Globe, Server } from 'lucide-react';
import icon from '@/app/icon.svg';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DEPLOY_URL, SOURCE_URL } from '@/lib/brand';
import { cn } from '@/lib/utils';
import { CopyButton } from './CopyButton';
import { type Feature, Features } from './Features';
import {
  BackupScene, DatabaseScene, DoorScene, FilesScene, LaterScene, PicturesScene, Porch, ReplyScene, SearchScene, SignatureScene, SnoozeScene, TogetherScene,
} from './LandingArt';
import { Logo } from './Logo';

const GUIDE = `${SOURCE_URL}#set-it-up`;
const TRY = `git clone ${SOURCE_URL}.git\ncd openporch\nnpm install\nnpm run demo`;

const EVERY_DAY: Feature[] = [
  { title: 'Find it with the words you know', text: 'Type from:priya has:attachment and it works. Filters understand the same words, so new mail can sort itself.', art: <SearchScene /> },
  { title: 'Take it back, or send it later', text: 'Undo gives you a few seconds to change your mind. Scheduled emails leave on time, even with the app closed.', art: <LaterScene /> },
  { title: 'Put it off until you need it', text: 'Snooze a conversation and it comes back to your inbox when you said. Labels and stars keep the rest in order.', art: <SnoozeScene /> },
  { title: 'See files without opening them', text: 'Word, Excel, PowerPoint and PDF files show a preview in the conversation. Office files are converted in your own browser, so they never go to an outside viewer.', art: <FilesScene /> },
];
const PRIVATE: Feature[] = [
  { title: 'Your mail sits in your own database', text: 'Cloudflare hands each email to your copy of the app, and the app saves it in your database. There is no OpenPorch company in between.', art: <DatabaseScene /> },
  { title: "Spam can't tell when you open it", text: 'Likely spam goes to its own folder and says why. Pictures stay hidden there, and in anything suspicious, so the sender never learns that you looked.', art: <PicturesScene /> },
  { title: 'A passkey, or a password and a code', text: 'Sign in with your fingerprint, face or screen lock. Without a passkey it always takes a password and a code, and eight wrong tries shut the door for 15 minutes.', art: <DoorScene /> },
  { title: 'A second copy somewhere else', text: 'Every email that arrives also goes to a backup mailbox you choose. If the app is ever down, you still have it.', art: <BackupScene /> },
];
const ADDRESSES: Feature[] = [
  { title: 'Together, or one at a time', text: 'See every address in one inbox, or open one by itself, with its own folders and links.', art: <TogetherScene /> },
  { title: 'Answer from the right one', text: 'A reply comes from the address the email was sent to. You can still pick another before you send.', art: <ReplyScene /> },
  { title: 'Sign each one differently', text: 'Every address can have its own signature. A vacation reply can answer for you while you are away.', art: <SignatureScene /> },
];

const NEEDS = [
  { icon: Globe, title: 'A domain on Cloudflare', text: 'Cloudflare carries your mail in and out. Sending to anyone needs its paid Workers plan.' },
  { icon: Database, title: 'A Neon database', text: 'This is where your mail is kept. Its free plan is enough to start.' },
  { icon: Server, title: 'Somewhere to run it', text: 'A host for Next.js apps, such as Vercel, which also has a free plan.' },
];

const QUESTIONS = [
  ['Is it hard to set up?', 'You need accounts at Vercel and Cloudflare, and a domain. A button puts your copy online. Then a guide in the app goes through the rest with you, checks each step, and moves your mail last, once everything is ready for it.'],
  ['What does it cost?', "OpenPorch is free. You only pay the services it runs on. Sending to anyone needs Cloudflare's paid Workers plan. Neon and Vercel have free plans, and you pay them only if you outgrow those."],
  ['Can I keep the address I have now?', "Yes, if it's on a domain you own and that domain is on Cloudflare. An address on a mail provider's own domain can't move here."],
  ['What happens to my old mail?', 'It stays with your old provider. OpenPorch starts with the first email that arrives after you switch.'],
  ["What's missing?", 'Video calls, chat, file storage and AI writing. So are spam detection that learns, sorting by importance, confidential mode, working offline, and sharing a mailbox with someone else.'],
  ['Who can see my mail?', 'You, and the services you chose to run it on. Each copy is one person’s mailbox, and the people who work on OpenPorch never get a copy.'],
  ['Is it ready to use every day?', "It's an early version. Try it on a domain you can spare first, and keep the backup copy on."],
];

const wrap = 'mx-auto w-full max-w-6xl px-5 sm:px-8';
const heading = 'text-3xl/tight font-bold tracking-tight text-balance sm:text-[2.6rem]/[1.12]';
const out = { target: '_blank', rel: 'noreferrer' };

function Section({ title, text, items, flip }: { title: string; text?: string; items: Feature[]; flip?: boolean }) {
  return (
    <section className={cn(wrap, 'py-14 sm:py-20')}>
      <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-14">
        <h2 className={heading}>{title}</h2>
        {text && <p className="mt-4 text-lg/relaxed text-pretty text-muted-foreground">{text}</p>}
      </div>
      <Features items={items} flip={flip} />
    </section>
  );
}

/** What OpenPorch is, for people who aren't signed in. `demo` is the address of the copy they can try, `signIn` of the sign-in page. */
export function Landing({ demo, signIn = '/login' }: { demo: string; signIn?: string }) {
  const tryIt = (className?: string) => <Button asChild className={cn('rounded-full', className)}><a href={demo}>Try the demo</a></Button>;
  return (
    // Always light, also on devices set to dark.
    <div data-theme="light" className="min-h-dvh overflow-x-clip">
      <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur-sm">
        <div className="flex h-16 items-center gap-1.5 px-4 sm:gap-2 sm:px-6">
          <Link href="/" className="mr-auto shrink-0 rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"><Logo own={null} size={26} /></Link>
          <Button asChild variant="ghost" className="rounded-full text-primary max-md:hidden"><a href={GUIDE} {...out}>Setup guide</a></Button>
          <Button asChild variant="ghost" className="rounded-full text-primary max-md:hidden"><a href={SOURCE_URL} {...out}>GitHub</a></Button>
          <Button asChild variant="outline" className="rounded-full px-3 text-primary max-[374px]:hidden sm:px-4"><Link href={signIn} prefetch={false}>Sign in</Link></Button>
          {tryIt('px-3.5 sm:px-4')}
        </div>
      </header>

      <main>
        <section className={cn(wrap, 'grid items-center gap-12 pt-14 pb-16 sm:pt-20 sm:pb-24 lg:grid-cols-[1fr_1.12fr] lg:gap-14')}>
          <div className="max-lg:text-center">
            <h1 className="text-[clamp(2.6rem,1.4rem+4.2vw,4.25rem)]/[1.04] font-bold tracking-[-0.03em] text-balance">Email that lives at your address</h1>
            <p className="mt-5 max-w-[38ch] text-lg/relaxed text-pretty text-muted-foreground max-lg:mx-auto sm:text-xl/relaxed">OpenPorch is an open source mail app for your own domain. It has search, labels, snooze and scheduled sending, and you run it yourself.</p>
            <div className="mt-8 flex flex-wrap items-center gap-2 max-lg:justify-center">
              {tryIt('h-12 px-7 text-base')}
              <Button asChild variant="ghost" className="h-12 rounded-full px-5 text-base text-primary"><a href={SOURCE_URL} {...out}>Get the code</a></Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">The demo needs no sign-up. You get a mailbox of made-up mail.</p>
          </div>
          <div className="mx-auto w-full max-w-xl lg:max-w-none"><Porch /></div>
        </section>

        <Section title="The tools you reach for every day" text="Find it, answer it, put it off or file it away, with keyboard shortcuts when you want to go faster." items={EVERY_DAY} />
        <Section title="Private, because you run it" items={PRIVATE} flip />
        <Section title="All your addresses, one front door" items={ADDRESSES} />

        <section className="bg-sidebar py-16 sm:py-20">
          <div className={wrap}>
            <h2 className={cn(heading, 'text-center')}>What you need to run it</h2>
            <div className="mt-12 grid gap-10 md:grid-cols-3">
              {NEEDS.map(({ icon: Icon, title, text }) => (
                <div key={title}>
                  <span className="grid size-11 place-items-center rounded-full bg-primary text-primary-foreground"><Icon className="size-5" /></span>
                  <h3 className="mt-5 text-xl font-semibold">{title}</h3>
                  <p className="mt-2 max-w-[38ch] text-base/relaxed text-muted-foreground">{text}</p>
                </div>
              ))}
            </div>
            <div className="mt-12 text-center">
              <Button asChild className="h-12 rounded-full px-7 text-base"><a href={DEPLOY_URL} {...out}>Deploy your own copy</a></Button>
              <p className="mt-4 text-sm text-muted-foreground">It opens Vercel. A guide in the app then helps you connect your domain.</p>
            </div>
          </div>
        </section>

        <section className={cn(wrap, 'py-16 text-center sm:py-24')}>
          <h2 className={heading}>Open source, all of it</h2>
          <p className="mx-auto mt-4 max-w-[56ch] text-lg/relaxed text-pretty text-muted-foreground">Read it, change it, put your own logo on it. To see it on your own computer first, with made-up mail, run this:</p>
          <div className="mx-auto mt-8 max-w-xl rounded-xl border bg-card text-left">
            <div className="flex items-center justify-between border-b py-2 pr-2 pl-5 text-sm text-muted-foreground">Terminal<CopyButton text={TRY}>Copy</CopyButton></div>
            <pre className="overflow-x-auto px-5 py-4 text-sm/loose"><code>{TRY}</code></pre>
          </div>
          <Button asChild variant="link" className="mt-6 text-base"><a href={GUIDE} {...out}>Then follow the setup guide</a></Button>
        </section>

        <section className="bg-sidebar py-16 sm:py-24">
          <div className={wrap}>
            <h2 className={cn(heading, 'text-center')}>Good questions</h2>
            <div className="mt-10 grid items-start gap-10 lg:grid-cols-[1.9fr_1fr] lg:gap-16">
              <Accordion type="single" collapsible defaultValue={QUESTIONS[0][0]} className="border-t">
                {QUESTIONS.map(([question, answer]) => (
                  <AccordionItem key={question} value={question} className="last:border-b">
                    <AccordionTrigger className="py-5 text-lg/snug font-semibold hover:no-underline [&>svg]:size-5">{question}</AccordionTrigger>
                    <AccordionContent className="max-w-[62ch] pb-6 text-base/relaxed text-muted-foreground">{answer}</AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
              <Card className="shadow-none">
                <CardHeader>
                  <CardTitle><h3 className="text-xl">Need a hand?</h3></CardTitle>
                  <CardDescription className="text-base/relaxed">The app walks you through setting it up. If something breaks or you miss a feature, say so on GitHub.</CardDescription>
                </CardHeader>
                <CardContent className="grid justify-items-start gap-2">
                  <Button asChild variant="link" className="h-auto p-0 text-base"><a href={GUIDE} {...out}>Open the setup guide</a></Button>
                  <Button asChild variant="link" className="h-auto p-0 text-base"><a href={`${SOURCE_URL}/issues`} {...out}>Report a problem</a></Button>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section className="px-5 py-16 text-center sm:px-8 sm:py-28">
          <Image src={icon} width={88} height={88} alt="" className="mx-auto" />
          <h2 className="mt-7 text-4xl/tight font-bold tracking-tight text-balance sm:text-5xl/tight">Come up and look around</h2>
          <p className="mx-auto mt-4 max-w-[44ch] text-lg/relaxed text-pretty text-muted-foreground">Read, answer, archive and break things. The mailbox is only yours, and it&apos;s deleted after a day.</p>
          {tryIt('mt-8 h-12 px-7 text-base')}
        </section>
      </main>

      <footer className="border-t bg-sidebar">
        <div className={cn(wrap, 'flex flex-wrap items-center gap-x-6 gap-y-3 py-8 text-sm')}>
          <span className="mr-auto max-sm:w-full"><Logo own={null} size={22} /></span>
          {[['Code', SOURCE_URL], ['Setup guide', GUIDE], ['License', `${SOURCE_URL}/blob/main/LICENSE`]].map(([name, href]) => <a key={name} href={href} {...out} className="py-1 hover:underline">{name}</a>)}
          <Link href={signIn} prefetch={false} className="py-1 hover:underline">Sign in</Link>
        </div>
      </footer>
    </div>
  );
}
