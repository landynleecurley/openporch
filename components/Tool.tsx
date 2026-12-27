'use client';

import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

type Props = React.ComponentProps<typeof Button> & {
  label: string;
  /** The keyboard shortcut that presses it. */
  keys?: string;
  /** Only the browser's own tooltip, for buttons repeated on every row. */
  plain?: boolean;
};

/** An icon button that says what it does. */
export function Tool({ label, keys, plain, className, onFocus, ...props }: Props) {
  const button = (
    <Button type={props.asChild ? undefined : 'button'} variant="ghost" size="icon" aria-label={label} title={plain ? label : undefined} data-key={keys}
      className={cn('text-muted-foreground max-md:size-10 aria-pressed:text-primary', className)} {...props} />
  );
  if (plain) return button;
  return (
    <Tooltip>
      {/* Getting the focus back after a menu closes shouldn't bring the tooltip up. */}
      <TooltipTrigger asChild onFocus={(e) => { onFocus?.(e); if (!e.currentTarget.matches(':focus-visible')) e.preventDefault(); }}>{button}</TooltipTrigger>
      <TooltipContent className="flex items-center gap-2">{label}{keys && <Kbd>{/[A-Z]/.test(keys) ? `Shift ${keys}` : keys}</Kbd>}</TooltipContent>
    </Tooltip>
  );
}
