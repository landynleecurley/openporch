import type { Metadata } from 'next';
import { Download } from 'lucide-react';
import { Section } from '@/components/Section';
import { SettingsPage } from '@/components/settings/Page';
import { Button } from '@/components/ui/button';
import { requireUser } from '@/lib/auth';
import { getStorage } from '@/lib/mailbox';
import { fileSize } from '@/lib/text';

export const metadata: Metadata = { title: 'Storage and export' };

export default async function DataPage() {
  await requireUser();
  const { bytes, emails, files, fileBytes, years } = await getStorage();
  return (
    <SettingsPage slug="data">
      <Section id="storage" title="Storage">
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(9rem,1fr))] gap-4">
          {[['Space used', fileSize(bytes), ''], ['Emails', emails.toLocaleString('en-US'), ''], ['Attachments', files.toLocaleString('en-US'), files > 0 ? fileSize(fileBytes) : '']].map(([name, value, more]) => (
            <div key={name}><dt className="text-sm text-muted-foreground">{name}</dt><dd className="text-xl font-semibold tracking-tight tabular-nums">{value}{more && <span className="pl-2 text-sm font-normal tracking-normal text-muted-foreground">{more}</span>}</dd></div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">How much fits depends on your database plan. Spam and trash are emptied after 30 days.</p>
      </Section>
      <Section id="export" title="Export your mail" about="One .mbox file with every email and attachment, except spam and trash. Other mail programs can open it, so you can always move or keep a copy.">
        {years.length === 0 ? <p className="text-sm text-muted-foreground">There is no mail to export yet.</p> : (
          <>
            <Button asChild className="justify-self-start max-md:h-10"><a href="/export" download><Download />Download everything</a></Button>
            {years.length > 1 && (
              <div className="grid gap-2">
                <p className="text-sm text-muted-foreground">A lot of mail? Take it one year at a time.</p>
                <div className="flex flex-wrap gap-2">{years.map((y) => <Button key={y} asChild variant="outline" size="sm" className="max-md:h-10"><a href={`/export?year=${y}`} download>{y}</a></Button>)}</div>
              </div>
            )}
            <p className="text-sm text-muted-foreground">Labels, drafts and settings aren&apos;t in it. Keep this page open until the download is done.</p>
          </>
        )}
      </Section>
    </SettingsPage>
  );
}
