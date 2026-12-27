'use client';

import { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronRight, Search } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { useMail } from '../Mail';
import { GROUPS, findSettings } from './sections';

const ITEM = 'flex items-center gap-3 rounded-md px-2.5 py-2.5 text-[15px] outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring @3xl/settings:gap-2.5 @3xl/settings:py-1.5 @3xl/settings:text-sm';

/**
 * The menu next to the page you chose. Where there's only room for one of
 * them, /mail/settings is the menu and each page has a way back to it.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  const { prefs } = useMail();
  const path = usePathname();
  const menu = path === '/mail/settings';
  const here = menu ? 'profile' : path.split('/')[3];
  const [typed, setTyped] = useState('');
  const found = findSettings(typed);

  return (
    <div className="@container/settings min-h-0 flex-1">
      <div className="grid h-full grid-cols-1 grid-rows-1 @3xl/settings:grid-cols-[15.5rem_minmax(0,1fr)]">
        <div className={`flex min-h-0 flex-col @3xl/settings:border-r ${menu ? '' : '@max-3xl/settings:hidden'}`}>
          <div className="grid gap-3 px-3 pt-3 pb-2">
            <div className="flex items-center gap-1.5">
              <SidebarTrigger className="size-8 text-muted-foreground max-md:size-10" />
              <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
            </div>
            <InputGroup>
              <InputGroupAddon><Search /></InputGroupAddon>
              <InputGroupInput type="search" value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') setTyped(''); }}
                placeholder="Search settings" aria-label="Search settings" autoComplete="off" />
            </InputGroup>
          </div>
          <nav aria-label="Settings" className="min-h-0 flex-1 overflow-y-auto px-3 pb-[max(1.5rem,var(--bar))]">
            {typed.trim() ? (
              <>
                <p role="status" className="px-2.5 py-2 text-xs text-muted-foreground">{found.length === 0 ? `Nothing in Settings matches "${typed.trim()}".` : `${found.length} found`}</p>
                <ul>
                  {found.map(({ name, section, href }) => (
                    <li key={href}>
                      <Link href={href} prefetch={false} className={ITEM} onClick={() => setTyped('')}>
                        <section.icon className="size-4.5 shrink-0 text-muted-foreground @3xl/settings:size-4" />
                        <span className="min-w-0"><span className="block truncate">{name}</span>{name !== section.name && <span className="block truncate text-xs text-muted-foreground">{section.name}</span>}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : GROUPS.map((group) => (
              <section key={group.name} aria-label={group.name} className="pt-3">
                <h2 className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{group.name}</h2>
                <ul>
                  {group.sections.map(({ slug, name, icon: Icon }) => (
                    <li key={slug}>
                      <Link href={`/mail/settings/${slug}`} prefetch={false} aria-current={!menu && slug === here ? 'page' : undefined}
                        className={`${ITEM} ${slug === here ? '@3xl/settings:bg-sidebar-accent @3xl/settings:font-medium' : ''}`}>
                        <Icon className="size-4.5 shrink-0 text-muted-foreground @3xl/settings:size-4" />
                        <span className="min-w-0 flex-1 truncate">{name}</span>
                        {slug === 'vacation' && prefs.vacation.on && <Badge variant="secondary">On</Badge>}
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground @3xl/settings:hidden" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </nav>
        </div>
        {/* A page of its own each time, so it starts at the top. */}
        <div key={path} className={`min-h-0 overflow-y-auto ${menu ? '@max-3xl/settings:hidden' : ''}`}>{children}</div>
      </div>
    </div>
  );
}
