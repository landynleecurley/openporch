import { Children } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty';
import { OWNED } from '../Section';

/** Things you made, with a button for one more. `children` are the rows of the list. */
export function Owned({ id, title, about, add, onAdd, empty, children }: {
  id: string; title: string; about?: React.ReactNode; add?: React.ReactNode; onAdd?: () => void;
  empty: { icon: LucideIcon; title: string; text: string }; children: React.ReactNode;
}) {
  const none = Children.count(children) === 0;
  return (
    <Card id={id} className="scroll-mt-20 gap-5 py-5">
      <CardHeader className="gap-1.5 px-5">
        <CardTitle><h3 className="text-base">{title}</h3></CardTitle>
        {about && <CardDescription className="col-span-full">{about}</CardDescription>}
        {add && <CardAction className="row-span-1 self-center"><Button type="button" size="sm" className="max-md:h-10" onClick={onAdd}>{add}</Button></CardAction>}
      </CardHeader>
      <CardContent className="px-5">
        {none ? (
          <Empty className="border border-dashed p-6 md:p-8">
            <EmptyHeader><EmptyMedia variant="icon"><empty.icon /></EmptyMedia><EmptyTitle className="text-base">{empty.title}</EmptyTitle><EmptyDescription>{empty.text}</EmptyDescription></EmptyHeader>
          </Empty>
        ) : <ul className={OWNED}>{children}</ul>}
      </CardContent>
    </Card>
  );
}
