'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Archive, CalendarClock, ChevronDown, Clock, FileText, Inbox, Layers, ListChecks, Mails, OctagonAlert, PenLine, Send, Settings, Star, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar,
} from '@/components/ui/sidebar';
import { SOURCE_URL } from '@/lib/brand';
import { placeLink } from '@/lib/links';
import type { Change } from '@/lib/mailbox';
import { shortAddress } from '@/lib/text';
import { type Count, type View, total } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Account } from './Account';
import { Logo } from './Logo';
import { useMail, useWhere } from './Mail';
import { SidebarItem } from './SidebarItem';
import { SidebarLabels } from './SidebarLabels';

const VIEWS: [View, string, typeof Inbox, drop?: Change][] = [
  ['inbox', 'Inbox', Inbox, 'inbox'],
  ['starred', 'Starred', Star, 'star'],
  ['snoozed', 'Snoozed', Clock],
  ['sent', 'Sent', Send],
  ['drafts', 'Drafts', FileText],
  ['scheduled', 'Scheduled', CalendarClock],
  ['archive', 'Archive', Archive, 'archive'],
  ['all', 'All mail', Mails],
  ['spam', 'Spam', OctagonAlert, 'spam'],
  ['trash', 'Trash', Trash2, 'trash'],
];
/** The rest are under "More". */
const ALWAYS: View[] = ['inbox', 'starred', 'snoozed', 'sent', 'drafts'];

type Props = {
  addresses: string[]; counts: Count[]; logo: string | null;
  /** No email has ever arrived, so the setup guide still has something to do. */
  unfinished: boolean;
  demo: boolean;
  /** "More" was left open last time. */
  startWithMore: boolean;
};

export function MailSidebar({ addresses, counts, logo, unfinished, demo, startWithMore }: Props) {
  const mail = useMail();
  const { setOpenMobile } = useSidebar();
  const { folder, user } = useWhere();
  const [more, setMore] = useState(startWithMore);
  const address = addresses[user ?? -1];
  const numbers = Object.fromEntries((['inbox', 'drafts', 'scheduled', 'spam'] as const).map((kind) => [kind, total(counts, kind, address)]));
  // What you're looking at and what's about to go out are never tucked away.
  const shown = (slug: View) => ALWAYS.includes(slug) || slug === folder || (slug === 'scheduled' && numbers.scheduled > 0);
  const toggle = (open: boolean) => {
    setMore(open);
    document.cookie = `sidebar_more=${open}; path=/; max-age=31536000; samesite=lax`;
  };
  const place = ([slug, name, Icon, change]: (typeof VIEWS)[number]) => (
    <SidebarItem key={slug} href={placeLink({ user, folder: slug })} name={name} icon={<Icon />} active={folder === slug} keys={`g ${slug}`} hidden={!more && !shown(slug)}
      count={numbers[slug]} dot={slug === 'inbox'} quiet={slug !== 'inbox'} what={slug === 'drafts' || slug === 'scheduled' ? 'waiting' : 'unread'}
      onThread={change && ((id) => mail.act([id], change))} />
  );

  return (
    <Sidebar collapsible="icon" className="print:hidden">
      <SidebarHeader className="gap-3 p-3 group-data-[collapsible=icon]:p-2">
        <Link href={placeLink({ user, folder: 'inbox' })} onClick={() => setOpenMobile(false)} className="flex h-9 items-center rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <span className="contents group-data-[collapsible=icon]:hidden"><Logo own={logo} size={27} /></span>
          <span className="hidden group-data-[collapsible=icon]:contents"><Logo own={logo} size={24} name={false} /></span>
        </Link>
        <Button type="button" className="max-lg:h-11 group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-0" data-key="c" aria-label="Write" onClick={() => { setOpenMobile(false); mail.write(); }}>
          <PenLine /><span className="group-data-[collapsible=icon]:hidden">Write</span>
        </Button>
      </SidebarHeader>
      {/* Going somewhere closes the drawer on phones. */}
      <SidebarContent className="gap-0 pb-6 [scrollbar-width:thin] group-data-[collapsible=icon]:overflow-y-auto group-data-[collapsible=icon]:[scrollbar-width:none]"
        onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpenMobile(false); }}>
        <SidebarGroup>
          <nav aria-label="Folders">
            <SidebarMenu>
              {VIEWS.filter(([slug]) => shown(slug)).map(place)}
              <SidebarMenuItem>
                <SidebarMenuButton tooltip={more ? 'Less' : 'More'} aria-expanded={more} className="max-lg:h-10" onClick={() => toggle(!more)}
                  // Something being dragged may be meant for a folder in here.
                  onDragEnter={(e) => { if (e.dataTransfer.types.includes('application/x-thread')) setMore(true); }}>
                  <ChevronDown className={cn('transition-transform', more && 'rotate-180')} /><span>{more ? 'Less' : 'More'}</span>
                </SidebarMenuButton>
              </SidebarMenuItem>
              {VIEWS.filter(([slug]) => !shown(slug)).map(place)}
            </SidebarMenu>
          </nav>
        </SidebarGroup>
        <SidebarLabels counts={counts} address={address} />
        {addresses.length > 1 && (
          <SidebarGroup>
            <SidebarGroupLabel>Addresses</SidebarGroupLabel>
            <SidebarMenu>
              {[undefined, ...addresses].map((a, i) => {
                const number = a === undefined ? undefined : i - 1;
                const name = a ? shortAddress(a, addresses) : 'All together';
                return (
                  <SidebarItem key={a ?? ''} href={placeLink({ user: number, folder: 'inbox' })} name={name} title={a} active={folder !== 'settings' && user === number} count={total(counts, 'inbox', a)}
                    icon={a ? <span aria-hidden className="grid size-4 shrink-0 place-items-center rounded-sm bg-current/15 text-[10px]/none font-semibold uppercase">{name[0]}</span> : <Layers />} />
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>
      {/* The list fades out where there's more of it below. */}
      <SidebarFooter className="relative pt-1 before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-6 before:bg-linear-to-t before:from-sidebar before:to-transparent max-lg:pb-[max(0.5rem,var(--bar))]">
        <SidebarMenu>
          {unfinished && (
            <SidebarMenuItem>
              <SidebarMenuButton asChild tooltip="Finish setting up" className="font-medium text-sidebar-primary max-lg:h-10">
                <Link href="/setup" prefetch={false}><ListChecks /><span>Finish setting up</span></Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          )}
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={folder === 'settings'} tooltip="Settings" className="max-lg:h-10">
              <Link href="/mail/settings" prefetch={false} aria-current={folder === 'settings' ? 'page' : undefined} onClick={() => setOpenMobile(false)}><Settings /><span>Settings</span></Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          <SidebarMenuItem><Account demo={demo} /></SidebarMenuItem>
        </SidebarMenu>
        {demo && (
          <p className="flex justify-between gap-2 px-2 pb-1 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
            <span className="truncate">Demo, nothing is sent</span> <a href={SOURCE_URL} target="_blank" rel="noopener" className="shrink-0 underline underline-offset-2">Get a copy</a>
          </p>
        )}
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
