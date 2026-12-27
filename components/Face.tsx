import { ShieldAlert } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { initials } from '@/lib/text';
import { COLORS } from '@/lib/types';
import { cn } from '@/lib/utils';

/** Everyone but you gets a color that stays the same. Gray is left out. */
function colorOf(address: string) {
  let n = 0;
  for (const c of address.toLowerCase()) n = (n * 31 + c.codePointAt(0)!) >>> 0;
  return COLORS[n % (COLORS.length - 1)];
}

/** The round picture next to a sender's name. */
export function Face({ name, address, you, suspicious }: { name: string; address: string; you: boolean; suspicious: boolean }) {
  return (
    <Avatar aria-hidden data-color={colorOf(address)} className="size-10 text-sm font-semibold select-none">
      <AvatarFallback className={cn('bg-label/15 text-label', you && 'bg-primary text-primary-foreground', suspicious && 'bg-destructive/10 text-destructive')}>
        {suspicious ? <ShieldAlert className="size-5" /> : initials(name, address)}
      </AvatarFallback>
    </Avatar>
  );
}
