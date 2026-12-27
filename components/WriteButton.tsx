'use client';

import { PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMail } from './Mail';

/** On phones and tablets, where the sidebar and its Write button are put away. */
export function WriteButton() {
  const mail = useMail();
  return (
    <Button type="button" size="lg" data-key="c" onClick={() => mail.write()}
      className="fixed right-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-20 h-12 rounded-full px-5 shadow-lg lg:hidden print:hidden"><PenLine />Write</Button>
  );
}
