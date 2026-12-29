'use client';

import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { Download, FolderDown, Paperclip } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { extension } from '@/lib/files';
import { fileSize } from '@/lib/text';
import type { AttachmentRow } from '@/lib/types';
import { useMail } from './Mail';
import { SaveLink, inApplesApp, shareFiles } from './SaveLink';
import { Tool } from './Tool';
import { FileName, download, fileIcon } from './viewer/parts';
import { Note, Thumb } from './viewer/Thumb';

const loadViewer = () => import('./viewer/Viewer');
const Viewer = dynamic(() => loadViewer().then((m) => m.Viewer), { ssr: false });

/** An email's files, all the same size. Opening one shows it large, with the others a step away. */
export function Attachments({ files, subject }: { files: AttachmentRow[]; subject: string }) {
  const { toast } = useMail();
  const [openId, setOpenId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const saved = files.filter((f) => f.saved);
  const open = saved.find((f) => f.id === openId);

  // It comes after the email, so it's ready when you open a file.
  useEffect(() => { void loadViewer().catch(() => {}); }, []);

  // A phone's back button closes the file, and not the email.
  useEffect(() => {
    if (!openId) return;
    const back = () => setOpenId(null);
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, [openId]);
  const show = (id: string) => { history.pushState(null, ''); setOpenId(id); };

  const downloadAll = async () => {
    setBusy(true);
    try {
      const data = await Promise.all(saved.map(async (f) => {
        const res = await fetch(`/attachments/${f.id}?download`);
        if (!res.ok) throw new Error(String(res.status));
        return new Uint8Array(await res.arrayBuffer());
      }));
      if (inApplesApp()) return await shareFiles(saved.map((f, i) => new File([data[i]], f.name, { type: f.type })), toast);
      const { zipSync } = await import('fflate');
      const inside: Record<string, Uint8Array> = {};
      saved.forEach((f, i) => {
        const end = extension(f.name) ? f.name.lastIndexOf('.') : f.name.length;
        // A slash would make a folder.
        const name = (n: number) => `${f.name.slice(0, end)}${n > 1 ? ` (${n})` : ''}${f.name.slice(end)}`.replace(/[/\\]/g, '-');
        let n = 1;
        while (Object.hasOwn(inside, name(n))) n++;
        inside[name(n)] = data[i];
      });
      // Pictures and documents are compressed already.
      const url = URL.createObjectURL(new Blob([zipSync(inside, { level: 0 }) as Uint8Array<ArrayBuffer>], { type: 'application/zip' }));
      const a = Object.assign(document.createElement('a'), { href: url, download: `${subject.replace(/[/\\:]/g, '-').slice(0, 60).trim() || 'Email'} - files.zip` });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      toast({ text: "Those didn't download. Try again.", bad: true });
    } finally {
      setBusy(false);
    }
  };

  if (files.length === 0) return null;
  return (
    <section className="mt-5 text-sm" aria-label="Attachments">
      <div className="mb-2.5 flex min-h-8 items-center gap-2 text-muted-foreground">
        <Paperclip className="size-4" />
        <span className="whitespace-nowrap"><span className="font-medium text-foreground">{files.length === 1 ? '1 attachment' : `${files.length} attachments`}</span> · {fileSize(files.reduce((n, f) => n + f.size, 0))}</span>
        {saved.length > 1 && <Button type="button" variant="ghost" size="sm" className="-mr-2 ml-auto print:hidden" disabled={busy} onClick={() => void downloadAll()}><FolderDown />{busy ? 'Getting them…' : 'Download all'}</Button>}
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,8.25rem),1fr))] gap-3 @lg:grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))]">
        {files.map((f) => (
          <li key={f.id} className="min-w-0 overflow-hidden rounded-lg border bg-card has-[[data-open]:hover]:border-ring/50 has-[[data-open]:hover]:shadow-sm">
            <div className="relative h-32 overflow-hidden border-b bg-muted">
              {f.saved ? (
                <>
                  <div inert className="size-full"><Thumb file={f} /></div>
                  <button type="button" data-open={f.id} aria-label={`Open ${f.name}`} onClick={() => show(f.id)}
                    className="absolute inset-0 w-full outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset" />
                </>
              ) : <Note icon={fileIcon(f)}>Too big to save here. It is in your backup mailbox.</Note>}
            </div>
            <div className="flex h-13 items-center gap-1 pr-1 pl-3 text-[13px]">
              <FileName file={f} />
              {f.saved && <Tool plain asChild size="icon-sm" label={`Download ${f.name}`} className="shrink-0 print:hidden"><SaveLink {...download(f)}><Download /></SaveLink></Tool>}
            </div>
          </li>
        ))}
      </ul>
      {open && <Viewer files={saved} file={open} onOpen={setOpenId} onClose={() => history.back()} />}
    </section>
  );
}
