'use client';

import { useState } from 'react';
import { FileText, Pencil, Plus, Trash2 } from 'lucide-react';
import { deleteTemplateAction, saveTemplateAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel, FieldTitle } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { htmlToText, oneLine } from '@/lib/text';
import type { Template } from '@/lib/types';
import { Editor } from '../Editor';
import { useMail } from '../Mail';
import { Tool } from '../Tool';
import { Owned } from './Owned';
import { useSave } from './Save';
import { EDITOR } from './Signatures';

const NEW: Template = { id: '', name: '', subject: '', html: '' };

export function Templates() {
  const { templates, toast, confirm } = useMail();
  const [open, setOpen] = useState<Template | null>(null);
  return (
    <>
      <Owned id="templates" title="Your templates" about='Use one from the menu in a writing window. "Save this as a template" there makes one too.' add={<><Plus />New template</>} onAdd={() => setOpen(NEW)}
        empty={{ icon: FileText, title: 'No templates yet', text: 'Good for answers you give often.' }}>
        {templates.map((t) => (
          <li key={t.id}>
            <span className="min-w-0 flex-1 py-1.5"><span className="block truncate font-medium">{t.name}</span><span className="block truncate text-muted-foreground">{oneLine(htmlToText(t.html)).slice(0, 120)}</span></span>
            <Tool plain label={`Edit ${t.name}`} onClick={() => setOpen(t)}><Pencil /></Tool>
            <Tool plain label={`Delete ${t.name}`} onClick={async () => {
              if (await confirm({ title: `Delete the template "${t.name}"?`, yes: 'Delete', bad: true })) deleteTemplateAction(t.id).catch(() => toast({ text: "That didn't work. Try again.", bad: true }));
            }}><Trash2 /></Tool>
          </li>
        ))}
      </Owned>
      <Dialog open={open !== null} onOpenChange={(to) => { if (!to) setOpen(null); }}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">{open && <Form template={open} onDone={() => setOpen(null)} />}</DialogContent>
      </Dialog>
    </>
  );
}

function Form({ template: t, onDone }: { template: Template; onDone: () => void }) {
  const [name, setName] = useState(t.name);
  const [subject, setSubject] = useState(t.subject);
  const [html, setHtml] = useState(t.html);
  const { save, pending, error } = useSave();
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (!pending) save(() => saveTemplateAction(t.id || null, name, subject, html), { done: 'Template saved.', then: onDone }); }}>
      <DialogHeader className="pb-5"><DialogTitle>{t.id ? 'Edit template' : 'New template'}</DialogTitle><DialogDescription className="sr-only">A template&apos;s name, subject and text.</DialogDescription></DialogHeader>
      <FieldGroup className="gap-5">
        <Field><FieldLabel htmlFor="template-name">Name</FieldLabel><Input id="template-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus={!t.id} /></Field>
        <Field><FieldLabel htmlFor="template-subject">Subject (optional)</FieldLabel><Input id="template-subject" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={500} /></Field>
        <Field><FieldTitle>Text</FieldTitle><div className={EDITOR}><Editor className="min-h-40" html={t.html} label="Template text" onChange={setHtml} /></div></Field>
        {error && !pending && <FieldError>{error}</FieldError>}
        <DialogFooter><Button type="button" variant="ghost" onClick={onDone}>Cancel</Button><Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save template'}</Button></DialogFooter>
      </FieldGroup>
    </form>
  );
}
