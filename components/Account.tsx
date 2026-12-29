'use client';

import { useTransition } from 'react';
import Link from 'next/link';
import { unstable_rethrow } from 'next/navigation';
import { ChevronsUpDown, CircleUser, LogOut, ShieldCheck } from 'lucide-react';
import { signOutAction } from '@/app/actions';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { SidebarMenuButton, useSidebar } from '@/components/ui/sidebar';
import { YourFace } from './Face';
import { useMail } from './Mail';

/** Who's signed in, with what they can do about it. */
export function Account({ demo }: { demo: boolean }) {
  const { name, addresses: [address = ''], toast } = useMail();
  const { isMobile, setOpenMobile } = useSidebar();
  const [leaving, start] = useTransition();
  const close = () => setOpenMobile(false);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton size="lg" aria-label={`Your account, ${name || address}`} disabled={leaving}>
          <YourFace className="size-8 text-xs" />
          <span className="grid min-w-0 flex-1 leading-tight"><span className="truncate font-medium">{name || address}</span>{name && <span className="truncate text-xs text-muted-foreground">{address}</span>}</span>
          <ChevronsUpDown className="text-muted-foreground" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={isMobile ? 'top' : 'right'} align="end" className="min-w-56 max-lg:*:min-h-10">
        <DropdownMenuItem asChild><Link href="/mail/settings/profile" prefetch={false} onClick={close}><CircleUser />Profile and addresses</Link></DropdownMenuItem>
        <DropdownMenuItem asChild><Link href="/mail/settings/security" prefetch={false} onClick={close}><ShieldCheck />Password and security</Link></DropdownMenuItem>
        {!demo && (
          <>
            <DropdownMenuSeparator className="min-h-0!" />
            <DropdownMenuItem onSelect={() => start(async () => {
              try { await signOutAction(); } catch (err) { unstable_rethrow(err); toast({ text: "That didn't work. Try again.", bad: true }); }
            })}><LogOut />Sign out</DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
