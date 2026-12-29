import { ShieldAlert } from 'lucide-react';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { initials } from '@/lib/text';
import { COLORS } from '@/lib/types';
import { cn } from '@/lib/utils';
import { useMail } from './Mail';

/** Everyone but you gets a color that stays the same. Gray is left out. */
function colorOf(address: string) {
  let n = 0;
  for (const c of address.toLowerCase()) n = (n * 31 + c.codePointAt(0)!) >>> 0;
  return COLORS[n % (COLORS.length - 1)];
}

/** The round picture next to a sender's name. */
export function Face({ name, address, suspicious }: { name: string; address: string; suspicious: boolean }) {
  return (
    <Avatar aria-hidden data-color={colorOf(address)} className="size-10 text-sm font-semibold select-none">
      <AvatarFallback className={cn('bg-label/15 text-label', suspicious && 'bg-destructive/10 text-destructive')}>
        {suspicious ? <ShieldAlert className="size-5" /> : initials(name, address)}
      </AvatarFallback>
    </Avatar>
  );
}

/** Your own: the photo from Settings, or your initials. */
export function YourFace({ className }: { className?: string }) {
  const { name, photo, addresses } = useMail();
  return (
    <Avatar aria-hidden className={cn('size-10 text-sm font-semibold select-none', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size */}
      {photo ? <img src={photo} alt="" className="size-full object-cover" /> : <AvatarFallback className="bg-primary text-primary-foreground">{initials(name, addresses[0] ?? '')}</AvatarFallback>}
    </Avatar>
  );
}
