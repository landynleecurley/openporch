import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/** Looks like shadcn's tabs, but each one is a page of its own, so they're links. */
export function LinkTabs({ label, tabs, current, className }: {
  label: string; tabs: { href: string; name: string; count?: number }[]; current: string; className?: string;
}) {
  return (
    <nav aria-label={label} className={cn('flex gap-1 overflow-x-auto border-b [scrollbar-width:none]', className)}>
      {tabs.map(({ href, name, count }) => (
        <Link key={href} href={href} prefetch={false} aria-current={href === current ? 'page' : undefined}
          className="-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 border-transparent px-3 max-sm:px-2.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:bg-accent aria-[current=page]:border-primary aria-[current=page]:text-foreground">
          {name}
          {!!count && <Badge variant="secondary" aria-label={`${count} unread`}>{count}</Badge>}
        </Link>
      ))}
    </nav>
  );
}
