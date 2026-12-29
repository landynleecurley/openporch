'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { FieldDescription } from '@/components/ui/field';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { APP_NAME } from '@/lib/brand';

/** A password you can look at while you type. Goes inside a Field. */
export function PasswordInput({ what = 'password', className, ...props }: React.ComponentProps<typeof InputGroupInput> & { what?: string }) {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const look = (e: React.KeyboardEvent) => setCaps(e.getModifierState('CapsLock'));
  return (
    <>
      {/* There's only one account here, but password managers want a name to save it under. */}
      <input hidden readOnly type="text" autoComplete="username" value={APP_NAME} />
      <InputGroup className={className}>
        <InputGroupInput maxLength={500} required {...props} type={shown ? 'text' : 'password'} autoCapitalize="none" autoCorrect="off" spellCheck={false} onKeyDown={look} onKeyUp={look} onBlur={() => setCaps(false)} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="icon-sm" aria-label={`${shown ? 'Hide' : 'Show'} the ${what}`} title={shown ? 'Hide' : 'Show'} onClick={() => setShown(!shown)}>{shown ? <EyeOff /> : <Eye />}</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {caps && <FieldDescription role="status">Caps Lock is on.</FieldDescription>}
    </>
  );
}
