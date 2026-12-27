'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { EMAIL_RE } from '@/lib/text';
import { cn } from '@/lib/utils';

type Contact = { address: string; name: string };

/** The lines at the top of an email you're writing. */
export const ROW = 'flex shrink-0 items-start gap-3 border-b px-4';
export const ROW_NAME = 'h-10 w-14 shrink-0 font-normal text-muted-foreground';

/** Addresses out of typed or pasted text, including "Ann Lee <ann@site.com>". */
export const splitAddresses = (text: string): string[] =>
  text.split(/[,;\n]+/).flatMap((part) => {
    const inside = /<([^<>\s]+)>/.exec(part)?.[1];
    return inside ? [inside] : part.trim().split(/\s+/);
  }).filter(Boolean);

/** A To, Cc or Bcc line. Each address becomes a chip, and people you've written to are suggested. */
export function Recipients({ name, value, onChange, autoFocus, children }: {
  name: string; value: string[]; onChange: (next: string[]) => void; autoFocus?: boolean; children?: React.ReactNode;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<Contact[]>([]);
  const [at, setAt] = useState(-1);
  const options = typed.trim() ? found.filter((c) => !value.includes(c.address)) : [];

  useEffect(() => {
    const q = typed.trim();
    if (!q) return;
    const stop = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/contacts?q=${encodeURIComponent(q)}`, { signal: stop.signal });
        if (res.ok) { setFound(await res.json()); setAt(-1); }
      } catch { /* Typing the whole address still works. */ }
    }, 120);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [typed]);

  const add = (more: string[]) => {
    setTyped('');
    setFound([]);
    setAt(-1);
    const next = [...value];
    for (const a of more) if (!next.some((b) => b.toLowerCase() === a.toLowerCase())) next.push(a);
    if (next.length > value.length) onChange(next);
  };

  return (
    <div className={ROW}>
      <Label htmlFor={id} className={ROW_NAME}>{name}</Label>
      <div className="relative flex min-h-10 min-w-0 flex-1 cursor-text flex-wrap items-center gap-1 py-1" onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); input.current?.focus(); } }}>
        {value.map((a) => (
          <Badge key={a} variant={EMAIL_RE.test(a) ? 'secondary' : 'destructive'} className="h-7 max-w-full pr-0.5 pl-2.5 text-sm font-normal">
            <span className="truncate">{a}</span>
            <button type="button" aria-label={`Remove ${a}`} className="grid size-6 shrink-0 place-items-center rounded-full opacity-70 outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => { onChange(value.filter((b) => b !== a)); input.current?.focus(); }}><X className="size-3" /></button>
          </Badge>
        ))}
        <input
          ref={input} id={id} value={typed} autoFocus={autoFocus} inputMode="email" autoComplete="off" autoCapitalize="none" spellCheck={false}
          className="h-7 min-w-24 flex-1 bg-transparent text-sm outline-none"
          role="combobox" aria-expanded={options.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
          aria-activedescendant={at >= 0 && options[at] ? `${id}-${at}` : undefined}
          onChange={(e) => {
            const text = e.target.value;
            if (/[,;]/.test(text)) add(splitAddresses(text));
            else setTyped(text);
          }}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text');
            if (!/[,;\n<]/.test(text.trim())) return;
            e.preventDefault();
            add(splitAddresses(text));
          }}
          onBlur={() => add(splitAddresses(typed))}
          onKeyDown={(e) => {
            if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && options.length > 0) {
              e.preventDefault();
              setAt(e.key === 'ArrowDown' ? (at + 1) % options.length : at <= 0 ? options.length - 1 : at - 1);
            } else if ((e.key === 'Enter' || e.key === 'Tab') && !e.metaKey && !e.ctrlKey && typed.trim()) {
              // Tab and Enter take the first suggestion unless a whole address was typed.
              e.preventDefault();
              const pick = options[at] ?? (EMAIL_RE.test(typed.trim()) ? undefined : options[0]);
              add(pick ? [pick.address] : splitAddresses(typed));
            } else if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) e.preventDefault();
            else if (e.key === 'Escape' && options.length > 0) { e.stopPropagation(); setFound([]); }
            else if (e.key === 'Backspace' && !typed && value.length > 0) onChange(value.slice(0, -1));
          }}
        />
        {options.length > 0 && (
          <ul id={`${id}-list`} role="listbox" className="absolute top-full -left-2 z-30 w-[min(22rem,calc(100%+1rem))] rounded-md border bg-popover p-1 text-popover-foreground shadow-md" aria-label="Suggestions">
            {options.map((c, i) => (
              <li key={c.address} id={`${id}-${i}`} role="option" aria-selected={i === at}
                className={cn('grid cursor-pointer rounded-sm px-2 py-1.5 text-sm/snug hover:bg-accent', i === at && 'bg-accent')}
                onMouseDown={(e) => { e.preventDefault(); add([c.address]); }}>
                {c.name && <span className="truncate font-medium">{c.name}</span>}<span className="truncate text-muted-foreground">{c.address}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {children}
    </div>
  );
}
