import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp';
import { cn } from '@/lib/utils';

type Props = {
  id: string; name: string;
  value?: string; onChange?: (value: string) => void;
  /** Called with the last digit. */
  onComplete?: () => void;
  invalid?: boolean; className?: string;
};

/** The six digits an authenticator app shows. */
export function CodeInput({ invalid, className, ...props }: Props) {
  return (
    // Apps show "123 456", so people paste it with the space.
    <InputOTP {...props} maxLength={6} pattern="^[0-9]*$" inputMode="numeric" autoComplete="one-time-code" required minLength={6} aria-invalid={invalid || undefined} pasteTransformer={(text) => text.replace(/\D/g, '')}>
      <InputOTPGroup className={cn('w-full max-w-72', className)}>
        {[0, 1, 2, 3, 4, 5].map((i) => <InputOTPSlot key={i} index={i} aria-invalid={invalid || undefined} className="h-11 min-w-0 flex-1 bg-background text-lg font-medium" />)}
      </InputOTPGroup>
    </InputOTP>
  );
}
