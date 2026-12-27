import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Color, Label } from '@/lib/types';

export const Dot = ({ color, className }: { color: Color; className?: string }) => (
  <span data-color={color} className={cn('mx-0.5 size-3 shrink-0 rounded-full bg-label', className)} />
);

export function LabelChip({ label, className, children }: { label: Pick<Label, 'name' | 'color'>; className?: string; children?: React.ReactNode }) {
  return <Badge data-color={label.color} variant="secondary" className={cn('bg-label/15 text-label', className)}>{children ?? label.name}</Badge>;
}
