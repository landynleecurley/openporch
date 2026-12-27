'use client';

import { useState } from 'react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { cn } from '@/lib/utils';

export type Feature = { title: string; text: string; art: React.ReactNode };

/** A list where the open line decides which picture shows. One is always open. */
export function Features({ items, flip }: { items: Feature[]; flip?: boolean }) {
  const [open, setOpen] = useState(items[0].title);
  return (
    <div className={cn('grid items-center gap-10 lg:gap-20', flip ? 'lg:grid-cols-[1fr_1.15fr]' : 'lg:grid-cols-[1.15fr_1fr]')}>
      {/* All in one cell, so the page keeps its height when the picture changes. */}
      <div className={cn('mx-auto grid w-full max-w-xl', flip && 'lg:order-last')}>
        {items.map(({ title, art }) => (
          <div key={title} className={cn('col-start-1 row-start-1 transition-[opacity,translate,visibility] duration-300 motion-reduce:transition-none', title !== open && 'invisible translate-y-2 opacity-0')}>{art}</div>
        ))}
      </div>
      <Accordion type="single" value={open} onValueChange={setOpen} className="mx-auto grid w-full max-w-xl gap-3">
        {items.map(({ title, text }) => (
          <AccordionItem key={title} value={title} className="border-b-0 border-l-3 pl-5 transition-colors data-[state=open]:border-primary">
            <AccordionTrigger className="-mx-2 px-2 py-2 text-lg/snug font-semibold text-muted-foreground hover:text-foreground hover:no-underline data-[state=open]:text-foreground sm:text-xl/snug [&>svg]:hidden">{title}</AccordionTrigger>
            <AccordionContent className="max-w-[46ch] pr-2 pb-3 text-base/relaxed text-muted-foreground">{text}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
}
