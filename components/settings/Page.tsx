import { useId } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, FieldContent, FieldDescription, FieldLabel, FieldTitle } from '@/components/ui/field';
import { SECTIONS } from './sections';

/** One page of Settings, named like it is in the menu. */
export function SettingsPage({ slug, children }: { slug: string; children: React.ReactNode }) {
  const { name, about } = SECTIONS.find((s) => s.slug === slug)!;
  return (
    <div className="flex max-w-3xl flex-col gap-4 px-3 pt-3 pb-16 @3xl/settings:px-7 @3xl/settings:pt-5">
      <header className="flex items-center gap-1.5 pb-1">
        <Button asChild variant="ghost" size="icon" className="size-10 shrink-0 text-muted-foreground @3xl/settings:hidden"><Link href="/mail/settings" prefetch={false} aria-label="All settings"><ArrowLeft /></Link></Button>
        <div className="min-w-0"><h2 className="text-lg/snug font-semibold tracking-tight">{name}</h2><p className="text-sm text-muted-foreground">{about}</p></div>
      </header>
      {children}
    </div>
  );
}

/** Choices under each other. */
export const Rows = ({ children }: { children: React.ReactNode }) => (
  <Card className="gap-0 divide-y py-0 [&>[data-slot=field]]:px-5 [&>[data-slot=field]]:py-4">{children}</Card>
);

/** What a choice does, next to the thing you change it with. Give `children` as a function to have it labelled. */
export function Row({ id: anchor, name, about, children }: { id?: string; name: string; about: React.ReactNode; children?: React.ReactNode | ((id: string) => React.ReactNode) }) {
  const id = useId();
  const labelled = typeof children === 'function';
  return (
    <Field id={anchor} orientation="horizontal" className="scroll-mt-20 flex-wrap items-center!">
      {/* Something wide goes underneath on phones. */}
      <FieldContent className="basis-44">
        {labelled ? <FieldLabel htmlFor={id}>{name}</FieldLabel> : <FieldTitle>{name}</FieldTitle>}
        <FieldDescription className="text-pretty!">{about}</FieldDescription>
      </FieldContent>
      {labelled ? children(id) : children}
    </Field>
  );
}
