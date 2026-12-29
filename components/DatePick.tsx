'use client';

import { useState } from 'react';
import { CalendarIcon, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useClock } from './Clock';
import { Tool } from './Tool';

/** A day, chosen from a calendar. */
export function DatePick({ id, value, onChange }: { id: string; value: Date | undefined; onChange: (day: Date | undefined) => void }) {
  const { locale } = useClock();
  const [open, setOpen] = useState(false);
  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button id={id} type="button" variant="outline" className={cn('flex-1 justify-start font-normal', !value && 'text-muted-foreground')}>
            <CalendarIcon />
            <span suppressHydrationWarning>{value ? value.toLocaleDateString(locale, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) : 'Choose a day'}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar mode="single" selected={value} defaultMonth={value} onSelect={(day) => { onChange(day); setOpen(false); }} />
        </PopoverContent>
      </Popover>
      {value && <Tool label="Clear" plain onClick={() => onChange(undefined)}><X /></Tool>}
    </div>
  );
}
