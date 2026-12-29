'use client';

import { useState } from 'react';
import { CalendarClock } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Separator } from '@/components/ui/separator';
import { type Preset, exactTime, snoozePresets } from '@/lib/when';
import { useClock } from './Clock';

/** Suggested times, or your own. Lives inside a Popover. */
export function WhenMenu({ title, presets, onPick }: { title: string; presets: (now: Date) => Preset[]; onPick: (at: number) => void }) {
  const clock = useClock();
  const [now] = useState(() => new Date());
  const [own, setOwn] = useState(false);
  const [day, setDay] = useState<Date | undefined>(now);
  const [time, setTime] = useState('08:00');
  const [error, setError] = useState('');
  return (
    <div className="grid gap-1">
      <p className="px-2 pt-1 pb-1.5 text-xs font-medium text-muted-foreground">{title}</p>
      {!own && presets(now).map((p) => (
        <Button key={p.name} type="button" variant="ghost" className="justify-between gap-6 px-2 font-normal" onClick={() => onPick(p.at)}>
          {p.name}<span className="text-xs text-muted-foreground">{exactTime(p.at, clock)}</span>
        </Button>
      ))}
      {own ? (
        <>
          <Calendar mode="single" required selected={day} onSelect={(d) => { setDay(d); setError(''); }} disabled={{ before: now }} className="p-1" />
          <div className="flex gap-2 p-1">
            <Input type="time" aria-label="Time" value={time} onChange={(e) => { setTime(e.target.value); setError(''); }} />
            <Button type="button" onClick={() => {
              const [h, m] = time.split(':').map(Number);
              const at = day ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m).getTime() : NaN;
              if (!(at > Date.now() + 60_000)) return setError('Choose a time that is still ahead.');
              onPick(at);
            }}>Set</Button>
          </div>
          {error && <FieldError className="px-1 pb-1">{error}</FieldError>}
        </>
      ) : (
        <>
          <Separator className="my-1" />
          <Button type="button" variant="ghost" className="justify-start px-2 font-normal" onClick={() => setOwn(true)}><CalendarClock />Choose a day and time</Button>
        </>
      )}
    </div>
  );
}

/** `children` is the button that opens it. */
export function SnoozeMenu({ children, onPick }: { children: React.ReactNode; onPick: (at: number) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="end" className="w-auto min-w-72 p-1.5">
        <WhenMenu title="Snooze until" presets={snoozePresets} onPick={(at) => { setOpen(false); onPick(at); }} />
      </PopoverContent>
    </Popover>
  );
}
