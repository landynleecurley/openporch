'use client';

import { Button } from '@/components/ui/button';
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from '@/components/ui/empty';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <Empty className="min-h-dvh">
      <EmptyHeader>
        <EmptyTitle>Your mail didn&apos;t load</EmptyTitle>
        <EmptyDescription>Nothing is lost. Try again in a moment.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent><Button type="button" onClick={reset}>Try again</Button></EmptyContent>
    </Empty>
  );
}
