'use client';

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Italic, Link2, List, ListOrdered, Palette, Quote, RemoveFormatting, Strikethrough, Type, Underline,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import { cleanHtml, escapeHtml } from '@/lib/html';
import { EMAIL_RE } from '@/lib/text';
import { cn } from '@/lib/utils';
import { Tool } from './Tool';

export type EditorHandle = {
  insert: (html: string) => void;
  setSignature: (html: string) => void;
  focus: () => void;
};

const BUTTONS = [
  ['bold', 'Bold', Bold], ['italic', 'Italic', Italic], ['underline', 'Underline', Underline], ['strikeThrough', 'Strikethrough', Strikethrough],
] as const;
const LISTS = [['insertUnorderedList', 'Bulleted list', List], ['insertOrderedList', 'Numbered list', ListOrdered]] as const;
const ALIGN = [['justifyLeft', 'Left', AlignLeft], ['justifyCenter', 'Center', AlignCenter], ['justifyRight', 'Right', AlignRight]] as const;
const SIZES = [['2', 'Small'], ['3', 'Normal'], ['5', 'Large'], ['6', 'Huge']] as const;
/** Readable on the white page most people's mail shows them on, and on a dark one. */
const COLORS = [['#c0392b', 'Red'], ['#c05a00', 'Orange'], ['#8a6d00', 'Yellow'], ['#2e7d4f', 'Green'], ['#2a6fbb', 'Blue'], ['#8145b5', 'Purple'], ['#75796f', 'Gray']] as const;

/**
 * The text you're writing, with formatting. It keeps its own content: `html`
 * is only what it starts with, and `onChange` hears about every edit.
 */
export function Editor({ html, onChange, onFiles, label, autoFocus, className, ref }: {
  className?: string;
  html: string; onChange: (html: string) => void; onFiles?: (files: File[]) => void; label: string; autoFocus?: boolean;
  ref?: React.Ref<EditorHandle>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState<string[]>([]);
  /** What was selected, while the focus is in a menu or the link box. */
  const spot = useRef<Range | null>(null);
  const [linking, setLinking] = useState<string | null>(null);

  useLayoutEffect(() => {
    const el = box.current!;
    el.innerHTML = cleanHtml(html);
    if (!autoFocus) return;
    el.focus();
    getSelection()?.collapse(el, 0);
    // Only what it starts with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const look = () => {
      if (!box.current?.contains(getSelection()?.anchorNode ?? null)) return;
      setOn([...BUTTONS, ...LISTS].map(([c]) => c as string).filter((c) => document.queryCommandState(c)));
    };
    document.addEventListener('selectionchange', look);
    return () => document.removeEventListener('selectionchange', look);
  }, []);

  const tell = () => onChange(box.current!.innerHTML);
  const run = (command: string, value?: string) => {
    box.current!.focus();
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand(command, false, value);
    tell();
  };

  useImperativeHandle(ref, () => ({
    insert: (more) => {
      const el = box.current!;
      if (!el.contains(getSelection()?.anchorNode ?? null)) {
        el.focus();
        getSelection()?.collapse(el, 0);
      }
      run('insertHTML', cleanHtml(more));
    },
    setSignature: (signature) => {
      const el = box.current!;
      const old = el.querySelector('.signature');
      const next = signature ? `<div class="signature">${cleanHtml(signature)}</div>` : '';
      if (old) old.outerHTML = next;
      else if (next) el.insertAdjacentHTML('beforeend', `<div><br></div>${next}`);
      tell();
    },
    focus: () => box.current?.focus(),
  }));

  const mark = () => {
    const selection = getSelection();
    spot.current = selection?.rangeCount && box.current?.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
    return selection;
  };
  const goBack = () => {
    box.current!.focus();
    if (!spot.current) return;
    getSelection()?.removeAllRanges();
    getSelection()?.addRange(spot.current);
  };
  const startLink = () => {
    const near = mark()?.anchorNode?.parentElement?.closest('a');
    setLinking(near && box.current?.contains(near) ? near.getAttribute('href') ?? '' : '');
  };
  const finishLink = () => {
    const typed = (linking ?? '').trim();
    setLinking(null);
    goBack();
    if (!typed) return run('unlink');
    const url = /^(https?:|mailto:|tel:)/i.test(typed) ? typed : EMAIL_RE.test(typed) ? `mailto:${typed}` : `https://${typed}`;
    if (getSelection()?.isCollapsed) run('insertHTML', cleanHtml(`<a href="${escapeHtml(url)}">${escapeHtml(typed)}</a>`));
    else run('createLink', url);
  };

  const hold = (e: React.MouseEvent) => e.preventDefault();
  const button = ([command, name, Icon]: readonly [string, string, typeof Bold]) => (
    <Toggle key={command} size="sm" aria-label={name} title={name} pressed={on.includes(command)} className="min-w-8 shrink-0 px-0 text-muted-foreground max-md:h-10 max-md:min-w-10"
      onMouseDown={hold} onPressedChange={() => run(command)}><Icon /></Toggle>
  );
  const tool = 'max-md:size-10 shrink-0';
  const menu = (name: string, icon: React.ReactNode, items: { command: string; value?: string; show: React.ReactNode }[]) => (
    <DropdownMenu modal={false} onOpenChange={(open) => { if (open) mark(); }}>
      <DropdownMenuTrigger asChild><Tool plain size="icon-sm" label={name} className={tool}>{icon}</Tool></DropdownMenuTrigger>
      <DropdownMenuContent align="start" onCloseAutoFocus={(e) => { e.preventDefault(); box.current?.focus(); }}>
        {items.map((i) => <DropdownMenuItem key={i.command + (i.value ?? '')} onSelect={() => { goBack(); run(i.command, i.value); }}>{i.show}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div className="flex flex-1 flex-col">
      <div ref={box} className={cn('written min-h-40 flex-1 px-4 py-3.5', className)} contentEditable role="textbox" aria-multiline="true" aria-label={label} suppressContentEditableWarning
        onInput={tell}
        onPaste={(e) => {
          const files = [...e.clipboardData.files].filter((f) => f.type.startsWith('image/'));
          const pasted = e.clipboardData.getData('text/html');
          if (files.length > 0 && onFiles && !pasted) {
            e.preventDefault();
            onFiles(files);
          } else if (pasted) {
            e.preventDefault();
            run('insertHTML', cleanHtml(pasted));
          }
        }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); startLink(); }
        }}
      />
      {linking !== null ? (
        <div className="flex gap-2 px-3 py-0.5">
          <Input autoFocus type="text" aria-label="Link address" placeholder="Paste or type a link" value={linking} inputMode="url" autoCapitalize="none" spellCheck={false} className="h-8"
            onChange={(e) => setLinking(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); finishLink(); }
              if (e.key === 'Escape') { e.stopPropagation(); setLinking(null); goBack(); }
            }} />
          <Button type="button" variant="outline" size="sm" onClick={finishLink}>{linking.trim() ? 'Add link' : 'No link'}</Button>
        </div>
      ) : (
        <div className="flex overflow-x-auto px-2 py-0.5 [scrollbar-width:none]" role="toolbar" aria-label="Formatting">
          {menu('Text size', <Type />, SIZES.map(([size, name]) => ({ command: 'fontSize', value: size, show: name })))}
          {BUTTONS.map(button)}
          {menu('Text color', <Palette />, [
            { command: 'removeFormat', show: 'Normal' },
            ...COLORS.map(([color, name]) => ({ command: 'foreColor', value: color, show: <><span className="size-3 rounded-full" style={{ background: color }} />{name}</> })),
          ])}
          {LISTS.map(button)}
          {menu('Align', <AlignLeft />, ALIGN.map(([command, name, Icon]) => ({ command, show: <><Icon />{name}</> })))}
          <Tool plain size="icon-sm" className={tool} label="Quote" onMouseDown={hold} onClick={() => run('formatBlock', 'blockquote')}><Quote /></Tool>
          <Tool plain size="icon-sm" className={tool} label="Link" onMouseDown={hold} onClick={startLink}><Link2 /></Tool>
          <Tool plain size="icon-sm" className={tool} label="Remove formatting" onMouseDown={hold} onClick={() => { run('formatBlock', 'div'); run('removeFormat'); }}><RemoveFormatting /></Tool>
        </div>
      )}
    </div>
  );
}
