import Link from 'next/link';
import { Paperclip, Star } from 'lucide-react';
import { shortAddress } from '@/lib/text';
import type { Folder, ThreadRow } from '@/lib/types';
import { Time } from './Time';

export function ThreadList({ threads, folder, query, openId, addresses }: {
  threads: ThreadRow[]; folder: Folder; query: string; openId?: string;
  /** Yours. Each email says which one it came to when there's more than one. */
  addresses: string[];
}) {
  return (
    <ul className="threads">
      {threads.map((t) => (
        <li key={t.id}>
          <Link
            href={`/${folder}/${t.id}${query}`}
            prefetch={false}
            className={t.unread ? 'thread unread' : 'thread'}
            aria-current={t.id === openId ? 'true' : undefined}
          >
            <span className="who">
              {t.unread && <span className="sr">Unread. </span>}
              {t.who}
            </span>
            <span className="when">
              {t.starred && <Star size={13} fill="currentColor" aria-label="Starred" />}
              <Time at={t.at} />
            </span>
            <span className="subject">{t.subject || '(no subject)'}</span>
            {t.hasFiles && <Paperclip size={15} className="clip" role="img" aria-label="Has attachments" />}
            <span className="snippet">{t.snippet}</span>
            {addresses.length > 1 && <span className="tag">{shortAddress(t.address, addresses)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}
