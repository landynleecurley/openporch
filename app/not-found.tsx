import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';

export default function NotFound() {
  return (
    <Empty className="min-h-dvh">
      <EmptyHeader>
        <EmptyTitle>That isn&apos;t here</EmptyTitle>
        <EmptyDescription>The conversation may have been deleted.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button asChild><Link href="/mail/inbox">Go to the inbox</Link></Button></EmptyContent>
    </Empty>
  );
}
