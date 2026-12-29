'use client';

import { useState } from 'react';
import Link from 'next/link';
import { SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { cn } from '@/lib/utils';

type Props = {
  href: string; name: string; icon: React.ReactNode; active: boolean;
  count?: number;
  /** Unread mail stands out. Other numbers, like how many drafts there are, stay quiet. */
  quiet?: boolean;
  /** What the number counts. */
  what?: string;
  /** Marks unread mail when the sidebar is folded and there's no room for a number. */
  dot?: boolean;
  /** Conversations can be dragged here from the list. */
  onThread?: (id: string) => void;
  /** The whole name, where a short one is shown. */
  title?: string;
  /** A keyboard shortcut that goes here. */
  keys?: string;
  /** Still there for its shortcut. */
  hidden?: boolean;
  /** A menu, shown instead of the number while you point at it. */
  children?: React.ReactNode;
};

/** A place to go in the sidebar. */
export function SidebarItem({ href, name, icon, active, count = 0, quiet = false, what = 'unread', dot, onThread, title, keys, hidden, children }: Props) {
  const [over, setOver] = useState(false);
  const loud = count > 0 && !quiet;
  const said = count > 0 ? `, ${count} ${what}` : '';
  const drop = onThread && {
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('application/x-thread')) return;
      e.preventDefault();
      setOver(true);
    },
    onDragLeave: () => setOver(false),
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      setOver(false);
      const id = e.dataTransfer.getData('application/x-thread');
      if (id) onThread(id);
    },
  };
  return (
    <SidebarMenuItem hidden={hidden}>
      <SidebarMenuButton asChild isActive={active} tooltip={(title ?? name) + said}
        className={cn('pr-3! group-data-[collapsible=icon]:pr-2! max-lg:h-10 data-over:bg-sidebar-accent data-over:ring-2 data-over:ring-sidebar-ring data-over:ring-inset', loud && 'font-semibold data-[active=true]:font-semibold')}>
        <Link href={href} prefetch={false} title={title} data-key={keys} data-over={over || undefined} aria-current={active ? 'page' : undefined} {...drop}>
          {icon}
          <span className="min-w-0 flex-1 truncate">{name}</span>
          {count > 0 && (
            <>
              <span className="sr-only">{said}</span>
              <span aria-hidden data-count className={cn('text-xs', quiet ? 'text-muted-foreground' : 'text-sidebar-primary', children && 'group-hover/menu-item:opacity-0 group-has-focus-visible/menu-item:opacity-0 group-has-data-[state=open]/menu-item:opacity-0 pointer-coarse:opacity-100')}>
                {count > 999 ? '999+' : count}
              </span>
            </>
          )}
        </Link>
      </SidebarMenuButton>
      {dot && count > 0 && <span aria-hidden data-dot className="pointer-events-none absolute top-1 right-1 hidden size-2 rounded-full bg-sidebar-primary ring-2 ring-sidebar group-data-[collapsible=icon]:block" />}
      {children}
    </SidebarMenuItem>
  );
}
