'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { placeLink } from '@/lib/links';
import { type Start, useMail } from './Mail';

/** Opens a writing window over the inbox, for links to /mail/compose and email links elsewhere. */
export function OpenWriter({ start }: { start: Partial<Start> }) {
  const mail = useMail();
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    mail.write(start);
    router.replace(placeLink({ folder: 'inbox' }));
  }, [mail, router, start]);
  return null;
}
