'use client';

import { useEffect, useState } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Kbd } from '@/components/ui/kbd';
import { useMail } from './Mail';

/** Most keys press the button marked with the same `data-key`. */
const HELP: [string, [keys: string, what: string][]][] = [
  ['Getting around', [
    ['j / k', 'Next / previous conversation'], ['o or Enter', 'Open it'], ['u', 'Back to the list'], ['/', 'Search'],
    ['g then i', 'Inbox'], ['g then s', 'Starred'], ['g then b', 'Snoozed'], ['g then t', 'Sent'], ['g then d', 'Drafts'], ['g then a', 'All mail'],
  ]],
  ['Conversations', [
    ['x', 'Select'], ['e', 'Archive'], ['#', 'Move to trash'], ['!', 'Report spam'], ['s', 'Star'], ['b', 'Snooze'], ['l', 'Labels'], ['m', 'Mute'],
    ['Shift + i', 'Mark as read'], ['Shift + u', 'Mark as unread'], ['z', 'Undo'],
  ]],
  ['Writing', [
    ['c', 'New email'], ['r', 'Reply'], ['a', 'Reply all'], ['f', 'Forward'], ['Ctrl or ⌘ + Enter', 'Send'], ['Ctrl or ⌘ + K', 'Add a link'], ['Esc', 'Save and close'],
  ]],
];
const PLACES: Record<string, string> = { i: 'inbox', s: 'starred', b: 'snoozed', t: 'sent', d: 'drafts', a: 'all' };

export function Shortcuts() {
  const mail = useMail();
  const [help, setHelp] = useState(false);
  const { prefs: { shortcuts }, undoLast } = mail;

  useEffect(() => {
    if (!shortcuts) return;
    let wentG = 0;
    const press = (e: KeyboardEvent) => {
      const at = e.target as HTMLElement;
      const typing = at.closest('input, textarea, select, [contenteditable], [role="dialog"], [role="alertdialog"], [role="menu"]');
      if (typing || e.metaKey || e.ctrlKey || e.altKey || e.repeat && !'jk'.includes(e.key)) return;
      const links = [...document.querySelectorAll<HTMLElement>('[data-list] [data-thread]')];
      const row = at.closest<HTMLElement>('[data-row]');
      const one = (key: string, scope: ParentNode = document) => scope.querySelector<HTMLElement>(`[data-key="${key}"]:not(:disabled)`);
      const go = (el: HTMLElement | null | undefined) => {
        if (!el) return;
        e.preventDefault();
        if (el.matches('input[type="search"]')) el.focus();
        else el.click();
      };

      if (Date.now() - wentG < 1500) {
        wentG = 0;
        return go(PLACES[e.key] ? one(`g ${PLACES[e.key]}`) : null);
      }
      switch (e.key) {
        case 'g': wentG = Date.now(); return;
        case '?': e.preventDefault(); return setHelp(true);
        case 'z': return undoLast();
        case 'j': case 'k': {
          const open = document.querySelector<HTMLElement>('[data-list] [data-thread][aria-current]');
          const from = links.indexOf(row?.querySelector<HTMLElement>('[data-thread]') ?? open ?? at);
          const next = links[from < 0 ? 0 : from + (e.key === 'j' ? 1 : -1)];
          e.preventDefault();
          next?.focus();
          // With a conversation open, moving along opens the next one.
          if (open) next?.click();
          return;
        }
        case 'o': return go(row?.querySelector<HTMLElement>('[data-thread]'));
        case 'x': return go(row && one('x', row));
        case 'c': case 'r': case 'a': case 'f': case 'u': case '/': case 'm': return go(one(e.key));
        case 'e': case '#': case '!': case 's': case 'b': case 'l': case 'I': case 'U': {
          // First whatever is selected, then the row you're on, then the open conversation.
          const selected = document.querySelector('[data-selected]');
          const convo = document.querySelector('[data-convo]');
          return go((selected && one(e.key, selected)) || (row && !selected && one(e.key, row)) || (convo && one(e.key, convo)));
        }
      }
    };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, [shortcuts, undoLast]);

  return <Dialog open={help} onOpenChange={setHelp}><ShortcutList /></Dialog>;
}

/** Every shortcut. Goes in a dialog. */
export function ShortcutList() {
  return (
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>Keyboard shortcuts</DialogTitle>
        <DialogDescription>Get through your mail without the mouse.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-x-10 gap-y-6 md:grid-cols-3">
        {HELP.map(([title, keys]) => (
          <section key={title}>
            <h3 className="mb-2 text-sm font-medium">{title}</h3>
            <dl className="text-sm">{keys.map(([k, what]) => (
              <div key={k} className="flex items-center justify-between gap-3 py-1"><dt className="text-muted-foreground">{what}</dt><dd className="shrink-0"><Kbd>{k}</Kbd></dd></div>
            ))}</dl>
          </section>
        ))}
      </div>
    </DialogContent>
  );
}
