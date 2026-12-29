import { ArrowDown, AtSign, Check, ChevronDown, Clock, CornerDownRight, Database, File, FileSpreadsheet, FileText, ImageOff, Inbox, Layers, Mail, PenLine, Presentation, Search, Send, Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Color } from '@/lib/types';
import { LabelChip } from './LabelChip';

/*
 * The landing page's pictures. They are drawn with the app's own colors, so
 * they follow light and dark. Every size is in em and one em is a fraction of
 * the column, so a picture grows and shrinks as a whole.
 */

type Box = { className?: string; children?: React.ReactNode };

/** The words next to a picture say the same, so screen readers skip it. */
function Stage({ className, children }: Box) {
  return <div aria-hidden="true" className="@container pointer-events-none w-full select-none"><div className={cn('relative text-[length:calc(100cqw/32)] leading-[1.35]', className)}>{children}</div></div>;
}

const Paper = ({ className, children }: Box) => (
  <div className={cn('rounded-[.7em] border bg-popover text-popover-foreground shadow-[0_.9em_2.2em_-1.1em_rgb(20_40_30/.4)]', className)}>{children}</div>
);

const Pill = ({ className, children }: Box) => (
  <Paper className={cn('flex items-center gap-[.5em] rounded-full px-[.95em] py-[.5em] text-[.85em] font-medium whitespace-nowrap [&_svg]:size-[1.15em] [&_svg]:shrink-0 [&_svg]:text-primary', className)}>{children}</Paper>
);

const Lines = ({ widths, className }: { widths: string[]; className?: string }) => (
  <div className={cn('grid gap-[.5em]', className)}>{widths.map((width, i) => <span key={i} className="h-[.5em] rounded-full bg-secondary" style={{ width }} />)}</div>
);

type RowProps = { who: string; what: string; when: string; label?: [string, Color]; unread?: boolean; star?: boolean; className?: string };
function Row({ who, what, when, label, unread, star, className }: RowProps) {
  return (
    <div className={cn('grid gap-[.2em] border-b px-[1em] py-[.7em] last:border-b-0', className)}>
      <div className="flex items-baseline justify-between gap-[1em]">
        <span className={cn('text-[.92em]', unread && 'font-bold')}>{who}</span>
        <span className={cn('text-[.7em] text-muted-foreground', unread && 'font-bold text-primary')}>{when}</span>
      </div>
      <div className="flex items-center gap-[.45em] text-[.8em]">
        {label && <LabelChip label={{ name: label[0], color: label[1] }} className="px-[.55em] py-[.05em] text-[.85em]" />}
        <span className={cn('truncate', unread ? 'font-semibold' : 'text-muted-foreground')}>{what}</span>
        {star !== undefined && <Star className={cn('ml-auto size-[1.1em] shrink-0 text-muted-foreground', star && 'fill-primary text-primary')} />}
      </div>
    </div>
  );
}

function Menu({ title, items, className }: { title?: string; items: [string, string?][]; className?: string }) {
  return (
    <Paper className={cn('p-[.4em] text-[.82em]', className)}>
      {title && <p className="px-[.8em] pt-[.4em] pb-[.3em] text-[.85em] text-muted-foreground">{title}</p>}
      {items.map(([name, note], i) => (
        <p key={name} className={cn('flex justify-between gap-[2em] rounded-[.5em] px-[.8em] py-[.5em] whitespace-nowrap', i === 0 && 'bg-accent')}>
          {name}{note && <span className="text-muted-foreground">{note}</span>}
        </p>
      ))}
    </Paper>
  );
}

const Toast = ({ className }: Box) => (
  <Paper className={cn('flex items-center gap-[2em] py-[.55em] pr-[.6em] pl-[1.1em] text-[.88em]', className)}>
    Sent.<span className="rounded-[.45em] bg-foreground px-[.8em] py-[.3em] text-[.88em] font-medium text-background">Undo</span>
  </Paper>
);

const SendButton = ({ children = 'Send' }: Box) => (
  <span className="inline-flex w-fit items-center gap-[.5em] rounded-[.5em] bg-primary px-[1em] py-[.5em] text-[.85em] font-medium text-primary-foreground [&_svg]:size-[1.05em]">{children}</span>
);

/** The house from the logo, holding whatever the scene shows. */
function Scene({ children }: Box) {
  return (
    <Stage className="h-[27em]">
      <svg viewBox="0 0 320 270" className="absolute inset-0 size-full fill-accent stroke-accent" strokeWidth="16" strokeLinejoin="round">
        <path d="M160 14 300 104H20Z" /><path d="M44 100H276V256H44Z" />
      </svg>
      {children}
    </Stage>
  );
}

export function Porch() {
  const light = 'motion-safe:animate-[lamp-on_1.6s_both]';
  return (
    <Stage className="h-[30.5em]">
      <div className={cn('absolute inset-x-0 top-0 mx-auto size-[30em] rounded-full bg-[radial-gradient(closest-side,light-dark(#f5b93f66,#f5b93f3d),transparent)]', light)} />
      <svg viewBox="0 0 320 305" className="absolute inset-0 size-full fill-[light-dark(#17543f,#2a6a53)] stroke-[light-dark(#17543f,#2a6a53)]">
        <path d="M160 14 308 90H12Z" strokeWidth="14" strokeLinejoin="round" />
        <g stroke="none">
          <rect x="30" y="92" width="260" height="16" />
          <rect x="36" y="104" width="14" height="176" /><rect x="270" y="104" width="14" height="176" />
          <rect x="16" y="276" width="288" height="11" rx="3" /><rect x="0" y="291" width="320" height="11" rx="3" />
          <circle cx="160" cy="60" r="13" className="fill-[#0f3a2b]" />
          <circle cx="160" cy="60" r="9.5" className={cn('fill-[#f5b93f]', light)} />
        </g>
      </svg>
      <Paper className="absolute top-[12.6em] left-[6.1em] h-[15em] w-[19.8em] overflow-hidden rounded-b-none border-b-0">
        <div className="flex items-center gap-[.6em] border-b px-[.9em] py-[.65em]">
          <span className="flex flex-1 items-center gap-[.5em] rounded-full bg-muted px-[.9em] py-[.45em] text-[.78em] text-muted-foreground"><Search className="size-[1.1em]" />Search mail</span>
          <span className="grid size-[1.9em] place-items-center rounded-full bg-primary text-primary-foreground"><PenLine className="size-[1em]" /></span>
        </div>
        <Row who="Priya Nair" what="Website for our paper studio" when="5:16 PM" label={['Clients', 'green']} unread />
        <Row who="Marcus Bell" what="Quote for a booking form" when="12:40 PM" label={['Clients', 'green']} unread />
        <Row who="Northside Hosting" what="Your December invoice" when="Dec 25" label={['Money', 'orange']} />
        <Row who="Elena Ortiz" what="Photos from the shoot" when="Dec 23" />
      </Paper>
      <Pill className="absolute top-[10.9em] right-0"><AtSign />hello@yourdomain.com</Pill>
      <Pill className="absolute top-[6.3em] left-0"><Clock />Snoozed until Monday</Pill>
      <Toast className="absolute right-[1.4em] bottom-[.5em]" />
    </Stage>
  );
}

export const SearchScene = () => (
  <Scene>
    <Pill className="absolute top-[8.4em] left-[2.6em] w-[26.8em] py-[.8em] text-[1em]"><Search />from:priya has:attachment</Pill>
    <Paper className="absolute top-[12.4em] left-[4.4em] w-[23.2em]">
      <Row who="Priya Nair" what="Website for our paper studio" when="5:16 PM" label={['Clients', 'green']} star />
      <Row who="Priya Nair" what="Logo files, second round" when="Dec 12" label={['Clients', 'green']} star={false} />
      <Row who="Priya Nair" what="Photos of the studio" when="Nov 30" label={['Clients', 'green']} star={false} className="opacity-60" />
    </Paper>
    <Paper className="absolute right-0 bottom-[1.2em] grid gap-[.5em] px-[1.1em] py-[.8em] text-[.82em]">
      <span className="text-muted-foreground">When an email matches</span>
      <span className="font-mono text-[.95em]">subject:invoice</span>
      <span className="flex items-center gap-[.5em]">Label it <LabelChip label={{ name: 'Money', color: 'orange' }} className="px-[.6em] py-[.1em] text-[.9em]" /></span>
    </Paper>
  </Scene>
);

export const LaterScene = () => (
  <Scene>
    <Paper className="absolute top-[7.2em] left-[2.4em] grid w-[22em] gap-[.9em] p-[1.2em]">
      <p className="border-b pb-[.7em] text-[.85em]"><span className="mr-[.9em] text-muted-foreground">To</span>marcus@bellroofing.example</p>
      <p className="text-[.92em]">Hi Marcus, yes, I can add that. Would a fixed price work for you?</p>
      <Lines widths={['88%', '54%']} />
      <SendButton><Send />Send<ChevronDown className="ml-[.3em]" /></SendButton>
    </Paper>
    <Menu className="absolute right-0 bottom-[4.4em]" title="Send later" items={[['Tomorrow morning', '8:00 AM'], ['Tomorrow afternoon', '1:00 PM'], ['Monday morning', '8:00 AM']]} />
    <Toast className="absolute bottom-[1.4em] left-[.4em]" />
  </Scene>
);

export const SnoozeScene = () => (
  <Scene>
    <Paper className="absolute top-[7em] left-[1.6em] w-[22.6em]">
      <Row who="Ruth Adler" what="Opening hours on the site" when="4:02 PM" label={['This week', 'purple']} star />
      <Row who="Marcus Bell" what="Quote for a booking form" when="12:40 PM" label={['Clients', 'green']} star={false} className="bg-accent" />
      <Row who="Northside Hosting" what="Your December invoice" when="Dec 25" label={['Money', 'orange']} star={false} />
      <Row who="Elena Ortiz" what="Photos from the shoot" when="Dec 23" star={false} />
    </Paper>
    <Menu className="absolute right-0 bottom-[2.2em]" title="Snooze until" items={[['Later today', '6:00 PM'], ['Tomorrow', '8:00 AM'], ['This weekend', 'Sat 8:00 AM'], ['Next week', 'Mon 8:00 AM']]} />
  </Scene>
);

const FileTile = ({ icon: Icon, name, className, children }: Box & { icon: typeof File; name: string }) => (
  <Paper className={cn('overflow-hidden', className)}>
    <div className="h-[6.6em] overflow-hidden p-[.9em] pb-0">{children}</div>
    <p className="flex items-center gap-[.5em] border-t bg-popover px-[.9em] py-[.6em] text-[.78em]"><Icon className="size-[1.2em] text-primary" />{name}</p>
  </Paper>
);

export const FilesScene = () => (
  <Scene>
    <div className="absolute top-[7.4em] left-[2.6em] grid w-[26.8em] grid-cols-2 gap-[1em]">
      <FileTile icon={FileSpreadsheet} name="job-list.xlsx">
        <div className="grid grid-cols-[1.35fr_1.15fr_1fr] border-t border-l text-[.64em] [&>*]:border-r [&>*]:border-b [&>*]:px-[.5em] [&>*]:py-[.42em]">
          {['Job', 'Town', 'Quote', 'Garage', 'Millbrook', '$6,300', 'Porch', 'Easton', '$1,150', 'Full roof', 'Millbrook', '$15,800'].map((cell, i) => <span key={i} className={cn('truncate', i < 3 && 'bg-muted font-semibold', i % 3 === 2 && 'text-right')}>{cell}</span>)}
        </div>
      </FileTile>
      <FileTile icon={Presentation} name="about-us.pptx">
        <div className="grid h-full content-center gap-[.4em] rounded-t-[.4em] bg-primary px-[1em] text-primary-foreground"><span className="font-bold">Bell Roofing</span><span className="text-[.75em]">Family run since 1988</span></div>
      </FileTile>
      <FileTile icon={FileText} name="agreement.docx"><p className="mb-[.7em] text-[.85em] font-bold">Website agreement</p><Lines widths={['100%', '94%', '97%', '60%']} /></FileTile>
      <FileTile icon={File} name="invoice-20418.pdf"><p className="mb-[.7em] flex justify-between text-[.85em] font-bold"><span>Invoice 20418</span><span>$14.00</span></p><Lines widths={['70%', '100%', '100%', '45%']} /></FileTile>
    </div>
  </Scene>
);

const Step = ({ icon: Icon, name, note, className }: { icon: typeof File; name: string; note: string; className?: string }) => (
  <Paper className={cn('flex items-center gap-[.9em] px-[1.1em] py-[.8em]', className)}>
    <span className="grid size-[2.3em] shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Icon className="size-[1.15em]" /></span>
    <span className="grid"><b className="text-[.92em]">{name}</b><span className="text-[.78em] text-muted-foreground">{note}</span></span>
  </Paper>
);
const Down = () => <ArrowDown className="mx-auto size-[1.3em] text-primary" />;

export const DatabaseScene = () => (
  <Scene>
    <div className="absolute top-[6.9em] left-[6.6em] grid w-[18.8em] gap-[.5em]">
      <Step icon={Mail} name="Your Cloudflare" note="Takes the email in" /><Down />
      <Step icon={Inbox} name="Your OpenPorch" note="Sorts it into a conversation" /><Down />
      <Step icon={Database} name="Your database" note="Keeps it" />
    </div>
  </Scene>
);

export const PicturesScene = () => (
  <Scene>
    <Paper className="absolute top-[7.2em] left-[5em] grid w-[22em] gap-[1em] p-[1.3em]">
      <div className="flex items-baseline justify-between"><b>Lucky Prize Center</b><span className="text-[.75em] text-muted-foreground">9:12 AM</span></div>
      <p className="text-[.84em] text-muted-foreground">Pictures are hidden so the sender can&apos;t tell you opened this. <span className="font-medium text-primary underline underline-offset-3">Show pictures</span></p>
      <div className="grid grid-cols-[1.6fr_1fr] gap-[.8em]">
        {[0, 1].map((i) => <span key={i} className="grid h-[5.6em] place-items-center rounded-[.5em] border border-dashed border-input text-muted-foreground"><ImageOff className="size-[1.5em]" /></span>)}
      </div>
      <Lines widths={['100%', '92%', '48%']} />
    </Paper>
  </Scene>
);

export const DoorScene = () => (
  <Scene>
    <Paper className="absolute top-[7.4em] left-[7em] grid w-[18em] gap-[1.1em] p-[1.5em]">
      <b className="text-[1.1em]">Sign in to your mail</b>
      <div className="grid gap-[.5em]"><span className="text-[.82em] font-medium">Password</span><span className="rounded-[.5em] border border-input px-[.8em] py-[.55em] tracking-[.2em]">••••••••••••••</span></div>
      <div className="grid gap-[.5em]"><span className="text-[.82em] font-medium">Code from your authenticator app</span>
        <span className="grid grid-cols-6 gap-[.45em] text-center text-[1.05em] font-semibold tabular-nums">{['4', '0', '7', '1', '', ''].map((n, i) => <span key={i} className={cn('h-[2.1em] rounded-[.45em] border border-input leading-[2em]', i === 4 && 'border-primary ring-[.15em] ring-primary/30')}>{n}</span>)}</span>
      </div>
      <span className="rounded-[.5em] bg-primary py-[.6em] text-center text-[.88em] font-medium text-primary-foreground">Sign in</span>
    </Paper>
  </Scene>
);

export const BackupScene = () => (
  <Scene>
    <Paper className="absolute top-[6.6em] left-[6.5em] w-[19em]"><Row who="Priya Nair" what="Website for our paper studio" when="Just now" unread /></Paper>
    <ArrowDown className="absolute top-[11.6em] left-[9.4em] size-[2em] rotate-25 text-primary" /><ArrowDown className="absolute top-[11.6em] right-[9.4em] size-[2em] -rotate-25 text-primary" />
    <div className="absolute inset-x-[1.6em] top-[14.6em] grid grid-cols-2 gap-[1.2em]">
      {[['Your inbox', 'hello@yourdomain.com'], ['Your backup', 'A mailbox somewhere else']].map(([name, note]) => (
        <Paper key={name} className="grid gap-[.9em] p-[1.1em]">
          <span className="grid"><b className="text-[.95em]">{name}</b><span className="text-[.74em] text-muted-foreground">{note}</span></span>
          <Lines widths={['100%', '72%']} />
          <span className="flex items-center gap-[.4em] text-[.8em] font-medium text-primary"><Check className="size-[1.2em]" />Arrived</span>
        </Paper>
      ))}
    </div>
  </Scene>
);

export const TogetherScene = () => (
  <Scene>
    <Paper className="absolute top-[10em] right-[1em] w-[19em]">
      {[['Priya Nair', 'sales'], ['Elena Ortiz', 'hello'], ['Northside Hosting', 'billing']].map(([who, to]) => (
        <div key={who} className="grid gap-[.55em] border-b py-[1em] pr-[1em] pl-[5.4em] last:border-b-0">
          <span className="flex justify-between text-[.86em]">{who}<span className="text-[.85em] text-muted-foreground">{to}</span></span><Lines widths={['82%']} />
        </div>
      ))}
    </Paper>
    <Paper className="absolute top-[6.4em] left-[1.2em] grid w-[14.6em] gap-[.15em] p-[.7em] text-[.95em]">
      <span className="px-[.7em] pt-[.3em] pb-[.4em] text-[.78em] text-muted-foreground">Addresses</span>
      {([['All together', 5, Layers], ['sales', 2, null], ['hello', 2, null], ['billing', 1, null]] as const).map(([name, n, Icon], i) => (
        <span key={name} className={cn('flex items-center gap-[.7em] rounded-[.5em] px-[.7em] py-[.55em]', i === 0 && 'bg-accent font-semibold')}>{Icon ? <Icon className="size-[1.1em]" /> : <span className="grid size-[1.1em] place-items-center rounded-[.25em] bg-current/15 text-[.7em] leading-none font-semibold uppercase">{name[0]}</span>}{name}<span className="ml-auto text-[.82em] font-medium text-primary">{n}</span></span>
      ))}
    </Paper>
  </Scene>
);

export const ReplyScene = () => (
  <Scene>
    <Paper className="absolute top-[6.4em] left-[2em] grid w-[21em] gap-[.7em] p-[1.2em]">
      <span className="grid"><b className="text-[.95em]">Marcus Bell</b><span className="text-[.76em] text-muted-foreground">to <span className="font-medium text-foreground">sales@yourdomain.com</span></span></span>
      <p className="text-[.88em]">Can you add a booking form to an existing site?</p>
    </Paper>
    <CornerDownRight className="absolute top-[15.2em] left-[4em] size-[2.2em] text-primary" />
    <Paper className="absolute right-[1.4em] bottom-[2em] grid w-[22em] gap-[.9em] p-[1.2em]">
      <p className="flex items-center border-b pb-[.7em] text-[.85em]"><span className="mr-[.9em] text-muted-foreground">From</span><span className="font-medium">sales@yourdomain.com</span><ChevronDown className="ml-auto size-[1.2em]" /></p>
      <p className="text-[.9em]">Hi Marcus, yes, I can.</p>
      <SendButton><Send />Send</SendButton>
    </Paper>
  </Scene>
);

export const SignatureScene = () => (
  <Scene>
    {([['sales@yourdomain.com', 'Sam Rivera', 'Websites for small shops', 'top-[6em] left-[.6em]'], ['billing@yourdomain.com', 'Rivera Web, Accounts', 'Invoices go out on the 1st', 'right-[.6em] bottom-[1.4em]']]).map(([from, name, note, place]) => (
      <Paper key={from} className={cn('absolute grid w-[17.2em] gap-[.9em] p-[1.1em]', place)}>
        <p className="border-b pb-[.6em] text-[.82em]"><span className="mr-[.9em] text-muted-foreground">From</span>{from}</p>
        <Lines widths={['94%', '58%']} />
        <span className="grid border-l-[.18em] border-primary pl-[.8em] text-[.88em]"><b>{name}</b><span className="text-muted-foreground">{note}</span></span>
      </Paper>
    ))}
  </Scene>
);
