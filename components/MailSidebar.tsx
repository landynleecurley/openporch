'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Archive, AtSign, CalendarClock, Clock, FileText, Inbox, Layers, ListChecks, Mails, OctagonAlert, PenLine, Send, Settings, Star, Tag, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sidebar, SidebarContent, SidebarFooter, SidebarGroup, SidebarGroupContent, SidebarGroupLabel, SidebarHeader, SidebarMenu, SidebarMenuBadge,
  SidebarMenuButton, SidebarMenuItem, SidebarRail, useSidebar,
} from '@/components/ui/sidebar';
import { type Place, placeLink } from '@/lib/links';
import type { Change } from '@/lib/mailbox';
import { shortAddress } from '@/lib/text';
import { type Count, type View, total } from '@/lib/types';
import { Dot } from './LabelChip';
import { Logo } from './Logo';
import { useMail, useWhere } from './Mail';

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

type Props = {
  addresses: string[]; counts: Count[]; logo: string | null;
  /** No email has ever arrived, so the setup guide still has something to do. */
  unfinished: boolean;
  /** Goes at the very bottom. */
  children: React.ReactNode;
};

export function MailSidebar({ addresses, counts, logo, unfinished, children }: Props) {
  const mail = useMail();
  const { setOpenMobile } = useSidebar();
  const { folder, name: label, user } = useWhere();
  const address = addresses[user ?? -1];
  const link = (folder: Place['folder'], name?: string) => placeLink({ user, folder, name });
  const [over, setOver] = useState('');
  const numbers = Object.fromEntries((['inbox', 'drafts', 'scheduled', 'spam'] as const).map((kind) => [kind, total(counts, kind, address)]));

  /** Conversations can be dragged here from the list. */
  const drop = (key: string, run: (id: string) => void) => ({
    'data-over': over === key || undefined,
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('application/x-thread')) return;
      e.preventDefault();
      setOver(key);
    },
    onDragLeave: () => setOver(''),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver('');
      const id = e.dataTransfer.getData('application/x-thread');
      if (id) run(id);
    },
  });
  const count = (n: number | undefined, what: string) =>
    (n ? <SidebarMenuBadge className="text-sidebar-primary max-lg:top-2.5" aria-label={`${n} ${what}`}>{n}</SidebarMenuBadge> : null);
  const item = 'max-lg:h-10 data-over:bg-sidebar-accent data-over:ring-2 data-over:ring-sidebar-ring data-over:ring-inset';

  return (
    <Sidebar collapsible="icon" className="print:hidden">
      <SidebarHeader className="gap-3 p-3 group-data-[collapsible=icon]:p-2">
        <Link href={link('inbox')} className="flex h-9 items-center rounded-md px-1 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
          <span className="contents group-data-[collapsible=icon]:hidden"><Logo own={logo} size={27} /></span>
          <span className="hidden group-data-[collapsible=icon]:contents"><Logo own={logo} size={24} name={false} /></span>
        </Link>
        <Button type="button" className="group-data-[collapsible=icon]:size-8 group-data-[collapsible=icon]:p-0" data-key="c" aria-label="Write" onClick={() => { setOpenMobile(false); mail.write(); }}>
          <PenLine /><span className="group-data-[collapsible=icon]:hidden">Write</span>
        </Button>
      </SidebarHeader>
      {/* Going somewhere closes the drawer on phones. */}
      <SidebarContent onClick={(e) => { if ((e.target as HTMLElement).closest('a')) setOpenMobile(false); }}>
        <SidebarGroup>
          <SidebarGroupContent asChild>
            <nav aria-label="Folders">
              <SidebarMenu>
                {VIEWS.map(([slug, name, Icon, change]) => (
                  <SidebarMenuItem key={slug}>
                    <SidebarMenuButton asChild isActive={folder === slug} tooltip={name} className={item}>
                      <Link href={link(slug)} prefetch={false} data-key={`g ${slug}`} aria-current={folder === slug ? 'page' : undefined} {...(change && drop(slug, (id) => mail.act([id], change)))}>
                        <Icon /><span>{name}</span>
                      </Link>
                    </SidebarMenuButton>
                    {count(numbers[slug], slug === 'inbox' || slug === 'spam' ? 'unread' : 'waiting')}
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </nav>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup className="group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>Labels</SidebarGroupLabel>
          <SidebarMenu>
            {mail.labels.map((l) => (
              <SidebarMenuItem key={l.id}>
                <SidebarMenuButton asChild isActive={folder === 'label' && label === l.name} className={item}>
                  <Link href={link('label', l.name)} prefetch={false} aria-current={folder === 'label' && label === l.name ? 'page' : undefined} {...drop(l.id, (id) => mail.label([id], l.id, true))}>
                    <Dot color={l.color} /><span>{l.name}</span>
                  </Link>
                </SidebarMenuButton>
                {count(total(counts, 'label', address, l.id), 'unread')}
              </SidebarMenuItem>
            ))}
            <SidebarMenuItem>
              <SidebarMenuButton asChild className="max-lg:h-10">
                <Link href="/mail/settings/organizing" prefetch={false}><Tag /><span>{mail.labels.length > 0 ? 'Manage labels' : 'Make a label'}</span></Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarGroup>
        {addresses.length > 1 && (
          <SidebarGroup className="group-data-[collapsible=icon]:hidden">
            <SidebarGroupLabel>Addresses</SidebarGroupLabel>
            <SidebarMenu>
              {[undefined, ...addresses].map((a, i) => {
                const number = a === undefined ? undefined : i - 1;
                return (
                  <SidebarMenuItem key={a ?? ''}>
                    <SidebarMenuButton asChild isActive={folder !== 'settings' && user === number} className="max-lg:h-10">
                      <Link href={placeLink({ user: number, folder: 'inbox' })} prefetch={false} title={a} aria-current={folder !== 'settings' && user === number || undefined}>
                        {a ? <AtSign /> : <Layers />}<span>{a ? shortAddress(a, addresses) : 'All together'}</span>
                      </Link>
                    </SidebarMenuButton>
                    {count(total(counts, 'inbox', a), 'unread')}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="border-t max-lg:pb-[max(0.5rem,var(--bar))]">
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
          <SidebarMenuItem>{children}</SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
