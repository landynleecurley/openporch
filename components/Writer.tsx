'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { ChevronDown, CornerUpLeft, FileText, Image as ImageIcon, Maximize2, Minimize2, Minus, Paperclip, Send, Trash2, X } from 'lucide-react';
import { addTemplateAction } from '@/app/actions';
import { discardDraftAction, refreshAction, removeFileAction, saveDraftAction, sendDraftAction } from '@/app/writing';
import { Button } from '@/components/ui/button';
import { ButtonGroup, ButtonGroupSeparator } from '@/components/ui/button-group';
import { Checkbox } from '@/components/ui/checkbox';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { MAX_FILES_BYTES, UPLOAD_PIECE, fileSize } from '@/lib/text';
import type { DraftFile } from '@/lib/types';
import { cn } from '@/lib/utils';
import { schedulePresets } from '@/lib/when';
import { Editor, type EditorHandle } from './Editor';
import { FileButton } from './FileButton';
import { type Start, newId, useMail } from './Mail';
import { ROW, ROW_NAME, Recipients } from './Recipients';
import { Tool } from './Tool';
import { WhenMenu } from './WhenMenu';

type Upload = DraftFile & { inline?: boolean; done: number };
const split = (list: string) => list.split(/[,\s]+/).filter(Boolean);
const TITLES = { new: 'New email', reply: 'Reply', forward: 'Forward' };

/**
 * Where you write. It saves a draft as you go. In a window of its own it has
 * `onSize`; without it, it sits inside a conversation.
 */
export function Writer({ start, small = false, large = false, onSize, onClose }: {
  start: Start; small?: boolean; large?: boolean;
  onSize?: (size: { small?: boolean; large?: boolean }) => void; onClose: () => void;
}) {
  const mail = useMail();
  const router = useRouter();
  const [draft, setDraft] = useState(start);
  const [files, setFiles] = useState<Upload[]>(() => start.files.map((f) => ({ ...f, done: f.size })));
  const [copies, setCopies] = useState({ cc: !!start.cc, bcc: !!start.bcc });
  const [error, setError] = useState(start.error ?? '');
  const [saved, setSaved] = useState<'' | 'saving' | 'saved' | 'failed'>('');
  const [sending, setSending] = useState(false);
  const [dropping, setDropping] = useState(false);
  const [ways, setWays] = useState(false);
  const id = useId();
  const editor = useRef<EditorHandle>(null);
  const form = useRef<HTMLFormElement>(null);
  // The newest text, for saving outside a render.
  const latest = useRef(start);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** `kept` is whether the server knows this draft at all. */
  const state = useRef({ dirty: false, kept: start.files.length > 0 || start.error !== null, over: false });

  const uploading = files.some((f) => f.done < f.size);
  const attached = files.filter((f) => !f.inline);

  const save = async (evenIfSame = false): Promise<boolean> => {
    clearTimeout(timer.current);
    if (state.current.over || (!state.current.dirty && !evenIfSame)) return true;
    state.current.dirty = false;
    setSaved('saving');
    try {
      const ok = await saveDraftAction(latest.current);
      if (ok) state.current.kept = true;
      setSaved(ok ? 'saved' : 'failed');
      return ok;
    } catch {
      state.current.dirty = true;
      setSaved('failed');
      return false;
    }
  };
  const change = (patch: Partial<Start>) => {
    latest.current = { ...latest.current, ...patch };
    state.current.dirty = true;
    setDraft(latest.current);
    setSaved('');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void save(), 1200);
  };

  // Leaving the page or conversation keeps what's written.
  useEffect(() => {
    const now = state.current;
    return () => {
      clearTimeout(timer.current);
      if (now.over || !now.dirty) return;
      now.dirty = false;
      void saveDraftAction(latest.current).then(refreshAction).catch(() => {});
    };
  }, []);

  const finish = () => {
    clearTimeout(timer.current);
    state.current.over = true;
    onClose();
  };
  const close = async () => {
    await save();
    const { kept } = state.current;
    finish();
    if (kept) {
      mail.toast({ text: 'Saved in Drafts.', seconds: 4 });
      void refreshAction();
    }
  };
  const discard = async () => {
    const last = latest.current;
    // The text can be brought back, but the files are gone.
    if (files.length > 0 && !(await mail.confirm({ title: 'Discard this draft?', text: 'Its files are deleted with it.', yes: 'Discard', bad: true }))) return;
    finish();
    void discardDraftAction(start.id).catch(() => {});
    if (state.current.kept || last !== start) {
      mail.toast({ text: 'Draft discarded.', action: { name: 'Undo', run: () => mail.write({ ...last, id: newId(), files: [], error: null }) } });
    }
  };

  const add = async (picked: File[], inline = false) => {
    if (picked.length === 0) return;
    const size = [...files, ...picked].reduce((n, f) => n + f.size, 0);
    if (size > MAX_FILES_BYTES) return setError(`Attachments can be ${fileSize(MAX_FILES_BYTES)} in total, and this would make ${fileSize(size)}. Send a link for the big ones.`);
    if (picked.some((f) => f.size === 0)) return setError("That's empty or a folder. Choose a file with something in it.");
    setError('');
    const added = picked.map((f) => ({ id: newId(), name: f.name, type: f.type, size: f.size, inline, done: 0 }));
    setFiles((all) => [...all, ...added]);
    // The files belong to the draft, so it has to exist first.
    const ready = await save(true);
    for (const [i, { id }] of added.entries()) {
      const file = picked[i];
      try {
        if (!ready) throw new Error('No draft');
        for (let at = 0; at < file.size; at += UPLOAD_PIECE) {
          const q = new URLSearchParams({ draft: start.id, at: String(at), name: file.name, type: file.type, ...(inline && { inline: '1' }) });
          const res = await fetch(`/draft-files/${id}?${q}`, { method: 'PUT', body: file.slice(at, at + UPLOAD_PIECE) });
          if (!res.ok) throw new Error(String(res.status));
          setFiles((all) => all.map((f) => (f.id === id ? { ...f, done: Math.min(at + UPLOAD_PIECE, file.size) } : f)));
        }
        if (inline) editor.current?.insert(`<img src="/draft-files/${id}" alt="${file.name.replace(/[<>"&]/g, '')}">`);
      } catch {
        setFiles((all) => all.filter((f) => f.id !== id));
        void removeFileAction(id).catch(() => {});
        setError(`${file.name} couldn't be attached. Try it again.`);
      }
    }
  };

  const submit = async (at?: number, archive = false) => {
    if (sending) return;
    if (uploading) return setError('Wait for the files to finish uploading.');
    const { to, cc, bcc, subject, html } = latest.current;
    if (!to && !cc && !bcc) return setError('Add who this is to.');
    const written = html.replace(/<div class="signature">[\s\S]*$/, '').replace(/<[^>]*>/g, ' ');
    if (/\b(attached|attachment|attaching|enclosed)\b/i.test(written) && attached.length === 0 
      && !(await mail.confirm({ title: 'Send without an attachment?', text: 'You mention one, but nothing is attached.', yes: 'Send anyway' }))) return;
    if (start.kind === 'new' && !subject.trim() && !(await mail.confirm({ title: 'Send without a subject?', yes: 'Send anyway' }))) return;
    clearTimeout(timer.current);
    setError('');
    setSending(true);
    try {
      const result = await sendDraftAction(latest.current, at);
      if (result.error !== undefined) {
        setSending(false);
        return setError(result.error);
      }
      finish();
      mail.sent(start.id, result.wait, at);
      if (archive && start.threadId) mail.act([start.threadId], 'archive');
    } catch (err) {
      unstable_rethrow(err);
      setSending(false);
      setError("The app didn't answer, so this may or may not have been sent. Check Sent before trying again.");
    }
  };

  const chooseFrom = (from: string) => {
    if (mail.prefs.signatures[from] !== mail.prefs.signatures[draft.from]) editor.current?.setSignature(mail.prefs.signatures[from] ?? '');
    change({ from });
  };

  const line = (key: 'to' | 'cc' | 'bcc', name: string, focus: boolean, children?: React.ReactNode) => (
    <Recipients name={name} value={split(draft[key])} onChange={(list) => change({ [key]: list.join(', ') })} autoFocus={focus}>{children}</Recipients>
  );

  const saveTemplate = async () => {
    const name = await mail.prompt({ title: 'Name this template', yes: 'Save', typed: latest.current.subject });
    if (name === null) return;
    const html = latest.current.html.replace(/(<div><br><\/div>)*<div class="signature">[\s\S]*$/, '');
    const result = await addTemplateAction(name, latest.current.kind === 'new' ? latest.current.subject : '', html).catch(() => ({ error: "That didn't work. Try again." }));
    mail.toast(result ? { text: result.error, bad: true } : { text: 'Template saved.' });
  };

  const windowed = !!onSize;
  const title = draft.subject || TITLES[draft.kind];
  return (
    <form
      ref={form}
      className={cn(
        'flex flex-col bg-background print:hidden',
        windowed
          ? 'pointer-events-auto h-[min(38rem,calc(100dvh-2.5rem))] w-[min(33rem,calc(100vw-2.5rem))] rounded-t-xl border shadow-2xl not-first:w-96 max-md:fixed max-md:inset-0 max-md:h-dvh max-md:w-full! max-md:rounded-none max-md:border-0'
          : 'mt-5 max-w-3xl rounded-xl border shadow-xs focus-within:border-ring',
        small && 'md:h-auto md:w-64!',
        large && 'md:fixed md:inset-x-[max(5vw,calc(50vw-29rem))] md:inset-y-[4dvh] md:h-auto md:w-auto! md:rounded-xl',
        dropping && 'outline-3 -outline-offset-3 outline-primary outline-dashed',
      )}
      aria-label={title}
      onSubmit={(e) => { e.preventDefault(); void submit(); }}
      onKeyDown={(e) => {
        e.stopPropagation();
        // Menus opened from here have their own keys.
        if (!e.currentTarget.contains(e.target as Node)) return;
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          // Leaving the box turns a half-typed address into a real one.
          (document.activeElement as HTMLElement | null)?.blur();
          setTimeout(() => form.current?.requestSubmit());
        } else if (e.key === 'Escape' && windowed) void close();
      }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDropping(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDropping(false); }}
      onDrop={(e) => {
        setDropping(false);
        if (e.dataTransfer.files.length === 0) return;
        e.preventDefault();
        void add([...e.dataTransfer.files]);
      }}
    >
      {windowed && (
        <header className={cn('flex shrink-0 items-center border-b bg-muted p-1 md:rounded-t-xl', small && 'md:border-b-0')}>
          <button type="button" className="min-w-0 flex-1 self-stretch truncate rounded-md px-3 text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onSize({ small: !small })} title={small ? 'Open' : 'Minimize'}>{title}</button>
          <Tool size="icon-sm" label={small ? 'Open' : 'Minimize'} className="max-md:hidden" onClick={() => onSize({ small: !small })}><Minus /></Tool>
          <Tool size="icon-sm" label={large ? 'Smaller' : 'Larger'} className="max-md:hidden" onClick={() => onSize({ large: !large, small: false })}>{large ? <Minimize2 /> : <Maximize2 />}</Tool>
          <Tool size="icon-sm" label="Save and close" onClick={() => void close()}><X /></Tool>
        </header>
      )}
      <div className={cn('flex min-h-0 flex-1 flex-col', windowed && 'overflow-y-auto')} hidden={small}>
        {mail.addresses.length > 1 && (
          <div className={ROW}>
            <Label htmlFor={`${id}-from`} className={ROW_NAME}>From</Label>
            {/* The browser's own list, without a box around it. */}
            <select id={`${id}-from`} className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none *:bg-popover *:text-popover-foreground" value={draft.from} onChange={(e) => chooseFrom(e.target.value)}>
              {[...new Set([draft.from, ...mail.addresses])].map((a) => <option key={a}>{a}</option>)}
            </select>
          </div>
        )}
        {line('to', 'To', start.kind !== 'reply' && !start.to, (
          <span className="flex h-10 items-center">
            {!copies.cc && <Button type="button" variant="ghost" size="xs" className="text-muted-foreground" onClick={() => setCopies({ ...copies, cc: true })}>Cc</Button>}
            {!copies.bcc && <Button type="button" variant="ghost" size="xs" className="text-muted-foreground" onClick={() => setCopies({ ...copies, bcc: true })}>Bcc</Button>}
          </span>
        ))}
        {copies.cc && line('cc', 'Cc', !start.cc)}
        {copies.bcc && line('bcc', 'Bcc', !start.bcc)}
        {draft.kind !== 'reply' && (
          <div className={ROW}>
            <Label htmlFor={`${id}-subject`} className={ROW_NAME}>Subject</Label>
            <Input id={`${id}-subject`} value={draft.subject} maxLength={500} autoComplete="off" onChange={(e) => change({ subject: e.target.value })}
              className="h-10 border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent" />
          </div>
        )}
        <Editor ref={editor} html={start.html} label="Message" autoFocus={start.kind === 'reply' || !!start.to}
          onChange={(html) => change({ html })} onFiles={(list) => void add(list, true)} />
        {draft.quoteOf && (
          <Label className="px-4 py-1.5 font-normal text-muted-foreground">
            <Checkbox checked={draft.quote} onCheckedChange={(on) => change({ quote: on === true })} />
            {draft.kind === 'forward' ? 'Include the original email' : 'Include the earlier email below'}
          </Label>
        )}
        {attached.length > 0 && (
          <ul className="grid gap-1 px-4 py-2 text-sm" aria-label="Attached files">
            {attached.map((f) => (
              <li key={f.id} className="flex min-w-0 items-center gap-2 rounded-md border bg-muted py-0.5 pr-0.5 pl-3">
                <Paperclip className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="truncate">{f.name}</span>
                <small className="shrink-0 text-xs text-muted-foreground tabular-nums">{f.done < f.size ? `${Math.round((f.done / f.size) * 100)}%` : fileSize(f.size)}</small>
                <Tool plain size="icon-sm" label={`Remove ${f.name}`} className="ml-auto" onClick={() => {
                  setFiles((all) => all.filter((o) => o.id !== f.id));
                  void removeFileAction(f.id).catch(() => {});
                }}><X /></Tool>
              </li>
            ))}
          </ul>
        )}
        {error && <FieldError className="px-4 py-2">{error}</FieldError>}
        <div className={cn('flex items-center gap-0.5 rounded-b-xl bg-background px-3 pt-1.5 pb-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]', windowed && 'sticky bottom-0')}>
          <ButtonGroup className="mr-1.5">
            <Button type="submit" disabled={sending || uploading} title="Send (Ctrl or ⌘ + Enter)"><Send />{sending ? 'Sending…' : 'Send'}</Button>
            <ButtonGroupSeparator />
            <Popover open={ways} onOpenChange={setWays}>
              <PopoverTrigger asChild><Button type="button" size="icon" className="w-8" aria-label="More ways to send" title="More ways to send" disabled={sending || uploading}><ChevronDown /></Button></PopoverTrigger>
              <PopoverContent align="start" side="top" className="w-auto min-w-72 p-1.5">
                {start.threadId && !windowed && (
                  <Button type="button" variant="ghost" className="mb-1 w-full justify-start px-2 font-normal" onClick={() => { setWays(false); void submit(undefined, true); }}><CornerUpLeft />Send and archive</Button>
                )}
                <WhenMenu title="Schedule send" presets={schedulePresets} onPick={(at) => { setWays(false); void submit(at); }} />
              </PopoverContent>
            </Popover>
          </ButtonGroup>
          <FileButton label="Attach files" icon={<Paperclip />} variant="ghost" size="icon" className="text-muted-foreground max-md:size-10" multiple onFiles={(list) => void add(list)} />
          <FileButton label="Put a picture in the text" icon={<ImageIcon />} variant="ghost" size="icon" className="text-muted-foreground max-md:size-10" multiple accept="image/png,image/jpeg,image/gif,image/webp" onFiles={(list) => void add(list, true)} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Tool label="Templates"><FileText /></Tool></DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-w-72" onCloseAutoFocus={(e) => e.preventDefault()}>
              {mail.templates.map((t) => (
                <DropdownMenuItem key={t.id} onSelect={() => {
                  editor.current?.insert(t.html);
                  if (t.subject && !latest.current.subject) change({ subject: t.subject });
                }}><span className="truncate">{t.name}</span></DropdownMenuItem>
              ))}
              {mail.templates.length > 0 && <DropdownMenuSeparator />}
              <DropdownMenuItem onSelect={() => void saveTemplate()}>Save this as a template</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => router.push('/mail/settings/writing')}>Manage templates</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <small className="flex-1 truncate pr-1 text-right text-xs text-muted-foreground" aria-live="polite">{saved === 'saved' ? 'Draft saved' : saved === 'failed' ? 'Not saved yet' : ''}</small>
          <Tool label="Discard draft" onClick={() => void discard()}><Trash2 /></Tool>
        </div>
      </div>
    </form>
  );
}
