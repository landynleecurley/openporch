import { ArrowUpRight, CircleCheck, CircleDashed, Info, TriangleAlert } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { CopyButton } from './CopyButton';

/* The pieces the setup guide is written with. */

/** Things to do in order. */
export const Todo = ({ children }: { children: React.ReactNode }) => (
  <ol className="grid gap-8 [counter-reset:todo] [&_code]:font-mono [&_code]:text-[13px] [&_code]:wrap-anywhere">{children}</ol>
);

export function Do({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <li className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 [counter-increment:todo] before:grid before:size-7 before:place-items-center before:rounded-full before:bg-accent before:text-sm before:font-semibold before:text-accent-foreground before:content-[counter(todo)] sm:gap-x-4">
      <div className="grid justify-items-start gap-3 text-[0.9375rem]/relaxed">
        <h2 className="text-base/7 font-semibold">{title}</h2>
        {children}
      </div>
    </li>
  );
}

/** Opens the right page of someone else's site next to this one. */
export const Go = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Button asChild variant="outline" size="sm" className="max-sm:h-10"><a href={href} target="_blank" rel="noreferrer">{children}<ArrowUpRight /></a></Button>
);

const ICONS = { done: CircleCheck, waiting: CircleDashed, careful: TriangleAlert, note: Info };

/** How something stands right now, read out when it changes. Or a note worth seeing. */
export function Status({ is, title, children }: { is: keyof typeof ICONS; title: React.ReactNode; children?: React.ReactNode }) {
  const Icon = ICONS[is];
  return (
    <Alert role={is === 'note' ? 'note' : 'status'} className={cn('w-full', is === 'done' && 'border-primary/30 bg-accent')}>
      <Icon aria-hidden className={cn(is === 'done' ? 'text-primary!' : is === 'careful' ? 'text-[light-dark(#94480a,#f0b482)]!' : 'text-muted-foreground!')} />
      <AlertTitle className="line-clamp-none wrap-anywhere">{title}</AlertTitle>
      {children && <AlertDescription className={cn('wrap-anywhere', is === 'done' && 'text-foreground/80')}>{children}</AlertDescription>}
    </Alert>
  );
}

/** Names and values to copy into a form somewhere else. */
export function Values({ rows }: { rows: [name: string, value: React.ReactNode][] }) {
  return (
    <dl className="w-full divide-y rounded-md border text-sm">
      {rows.map(([name, value]) => (
        <div key={name} className="grid gap-1.5 px-3.5 py-3">
          <dt className="font-mono text-[13px] font-medium">{name}</dt>
          <dd className="flex flex-wrap items-center gap-x-3 gap-y-2 text-muted-foreground">
            {typeof value === 'string' ? <Value text={value} /> : value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const Value = ({ text }: { text: string }) => (
  <><code className="min-w-0 flex-1 basis-48 text-foreground">{text}</code><CopyButton text={text}>Copy</CopyButton></>
);

/** Text to copy as it is, over as many lines as it needs. */
export const CopyBox = ({ text }: { text: string }) => (
  <div className="flex w-full flex-wrap items-start gap-3 rounded-md border bg-muted/50 px-3.5 py-3">
    <pre className="min-w-0 flex-1 basis-48 font-mono text-[13px]/relaxed whitespace-pre-wrap wrap-anywhere">{text}</pre>
    <CopyButton text={text}>Copy</CopyButton>
  </div>
);

/** Help for when a step doesn't go as written. */
export function Trouble({ items }: { items: [question: string, answer: React.ReactNode][] }) {
  return (
    <Accordion type="single" collapsible className="w-full border-t">
      {items.map(([question, answer]) => (
        <AccordionItem key={question} value={question}>
          <AccordionTrigger className="text-[0.9375rem]">{question}</AccordionTrigger>
          <AccordionContent className="grid gap-2 text-[0.9375rem]/relaxed text-muted-foreground [&_code]:font-mono [&_code]:text-[13px] [&_ul]:grid [&_ul]:list-disc [&_ul]:gap-2 [&_ul]:pl-5">{answer}</AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}
