import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/** A button that asks for files. The label can be its text, or only there for screen readers. */
export function FileButton({ label, icon, accept, multiple, onFiles, className, ...props }: Omit<React.ComponentProps<typeof Button>, 'children'> & {
  label: string; icon: React.ReactNode; accept?: string; multiple?: boolean; onFiles: (files: File[]) => void;
}) {
  const bare = props.size === 'icon';
  return (
    <Button asChild {...props} className={cn('relative has-focus-visible:border-ring has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50', className)}>
      <label title={bare ? label : undefined}>
        {icon}
        <span className={bare ? 'sr-only' : undefined}>{label}</span>
        <input type="file" className="sr-only" accept={accept} multiple={multiple}
          onChange={(e) => { onFiles([...(e.target.files ?? [])]); e.target.value = ''; }} />
      </label>
    </Button>
  );
}
