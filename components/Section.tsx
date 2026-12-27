import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

/** One subject on a settings page. */
export function Section({ title, about, id, children }: { title: string; about?: React.ReactNode; id?: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="scroll-mt-20 gap-5 py-5">
      <CardHeader className="gap-1.5 px-5">
        <CardTitle><h3 className="text-base">{title}</h3></CardTitle>
        {about && <CardDescription>{about}</CardDescription>}
      </CardHeader>
      <CardContent className="grid grid-cols-1 gap-5 px-5">{children}</CardContent>
    </Card>
  );
}

/** Things you have, one under another. */
export const OWNED = 'divide-y rounded-md border text-sm [&>li]:flex [&>li]:min-h-11 [&>li]:items-center [&>li]:gap-2 [&>li]:py-1 [&>li]:pr-1.5 [&>li]:pl-3';
