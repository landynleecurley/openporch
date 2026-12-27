'use client';

import { useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { unstable_rethrow, useRouter } from 'next/navigation';
import { CornerUpLeft, Paperclip, ReplyAll, Send, X } from 'lucide-react';
import { sendAction } from '@/app/actions';
import { MAX_FILES_BYTES, fileSize } from '@/lib/text';

/*
 * What you're writing is kept in this tab until it's sent or discarded, so
 * opening another email, or being signed out, doesn't lose it.
 */
const DRAFT = 'draft:';
const FIELDS = ['from', 'to', 'subject', 'text'] as const;
type Draft = Partial<Record<(typeof FIELDS)[number], string>>;

const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

function writeDraft(key: string, draft: Draft | null) {
  try {
    if (draft?.text?.trim() || draft?.subject?.trim()) sessionStorage.setItem(key, JSON.stringify(draft));
    else sessionStorage.removeItem(key);
  } catch { /* Storage is full or off. Writing still works. */ }
  listeners.forEach((fn) => fn());
}

function readDraft(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

export function clearDrafts() {
  try {
    for (const key of Object.keys(sessionStorage)) if (key.startsWith(DRAFT)) sessionStorage.removeItem(key);
  } catch { /* Nothing was kept. */ }
}

type Props = {
  threadId?: string;
  addresses: string[];
  from: string;
  /** Who a reply goes to. */
  to?: string;
  /** Everyone on the conversation, when that's more than `to`. */
  everyone?: string;
};

/** A reply when it's given a conversation, otherwise a new email. */
export function SendForm(props: Props) {
  const { threadId, to = '', everyone } = props;
  const key = DRAFT + (threadId ?? 'new');
  const hasDraft = useSyncExternalStore(subscribe, () => readDraft(key) !== null, () => false);
  const [writingTo, setWritingTo] = useState<string | null>(threadId ? null : to);
  const [sent, setSent] = useState('');

  if (writingTo !== null) {
    return (
      <Writer
        {...props}
        to={writingTo}
        draftKey={key}
        onDone={(message) => {
          setSent(message);
          setWritingTo(null);
        }}
      />
    );
  }

  const start = (recipients: string) => {
    setSent('');
    setWritingTo(recipients);
  };
  return (
    <div className="reply">
      {sent && <p role="status" className="sent">{sent}</p>}
      <button type="button" className="btn btn-main" onClick={() => start(to)}>
        <CornerUpLeft size={16} aria-hidden />
        {hasDraft ? 'Continue your reply' : 'Reply'}
      </button>
      {everyone && !hasDraft && (
        <button type="button" className="btn" onClick={() => start(everyone)}>
          <ReplyAll size={16} aria-hidden />
          Reply all
        </button>
      )}
    </div>
  );
}

function Writer({ threadId, addresses, from, to, draftKey, onDone }: Props & {
  draftKey: string; onDone: (message: string) => void;
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const size = files.reduce((n, f) => n + f.size, 0);
  const tooBig = size > MAX_FILES_BYTES;

  const field = (name: string) =>
    form.current?.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null;

  useLayoutEffect(() => {
    const saved = readDraft(draftKey);
    if (!saved) return;
    const draft = JSON.parse(saved) as Draft;
    for (const name of FIELDS) {
      const input = field(name);
      if (input && draft[name] !== undefined) input.value = draft[name];
    }
  }, [draftKey]);

  const keep = () => writeDraft(draftKey, Object.fromEntries(FIELDS.map((n) => [n, field(n)?.value])));

  const submit = () => {
    const data = new FormData(form.current!);
    for (const f of files) data.append('files', f);
    setError('');
    start(async () => {
      try {
        const result = await sendAction(threadId ?? null, data);
        if (result.error !== undefined) return setError(result.error);
        writeDraft(draftKey, null);
        // A new email opens in Sent, unless there's something to tell first.
        if (!threadId && result.thread && !result.warning) router.push(`/sent/${result.thread}`);
        else onDone(result.warning ?? result.sent);
      } catch (err) {
        unstable_rethrow(err);
        setError("The app didn't answer, so this may or may not have been sent. Check Sent before trying again.");
      }
    });
  };

  const discard = () => {
    if (field('text')?.value.trim() && !confirm('Discard what you wrote?')) return;
    writeDraft(draftKey, null);
    if (threadId) onDone('');
    else router.push('/inbox');
  };

  return (
    <form
      ref={form}
      className="send"
      onInput={keep}
      onChange={keep}
      // Not `action`, which would empty the form when sending fails.
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending && !tooBig) submit();
      }}
    >
      <label className="row">
        <span>From</span>
        <select name="from" defaultValue={from}>
          {addresses.map((a) => <option key={a}>{a}</option>)}
        </select>
      </label>
      <label className="row">
        <span>To</span>
        <input name="to" defaultValue={to} autoComplete="off" autoCapitalize="none" spellCheck={false} inputMode="email" autoFocus={!threadId} required />
      </label>
      {!threadId && (
        <label className="row">
          <span>Subject</span>
          <input name="subject" maxLength={500} autoComplete="off" />
        </label>
      )}
      <textarea name="text" rows={threadId ? 7 : 14} aria-label="Message" autoFocus={!!threadId} required />
      {files.length > 0 && (
        <ul className="picked" aria-label="Attached files">
          {files.map((f, i) => (
            <li key={`${i}-${f.name}`}>
              <Paperclip size={14} aria-hidden />
              <span>{f.name}</span>
              <small>{fileSize(f.size)}</small>
              <button type="button" aria-label={`Remove ${f.name}`} title="Remove" disabled={pending}
                onClick={() => setFiles(files.filter((_, j) => j !== i))}>
                <X size={15} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div aria-live="polite">
        {tooBig && <p className="error">These files are {fileSize(size)}. You can send up to 3 MB, so remove one or send a link.</p>}
        {error && !pending && <p className="error">{error}</p>}
      </div>
      <div className="send-bar">
        <button type="submit" className="btn btn-main" disabled={pending || tooBig}>
          <Send size={16} aria-hidden />
          {pending ? 'Sending…' : 'Send'}
        </button>
        <label className="btn attach">
          <Paperclip size={16} aria-hidden />
          Attach
          <input type="file" multiple className="sr" disabled={pending}
            onChange={(e) => {
              const added = [...(e.target.files ?? [])];
              setFiles((all) => [...all, ...added]);
              // So the same file can be picked again after removing it.
              e.target.value = '';
            }} />
        </label>
        <button type="button" className="btn" disabled={pending} onClick={discard}>Discard</button>
      </div>
    </form>
  );
}
