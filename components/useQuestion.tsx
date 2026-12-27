'use client';

import { useCallback, useRef, useState } from 'react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';

export type Question = {
  title: string; text?: string;
  /** What the button that goes ahead says. */
  yes: string;
  /** It deletes something. */
  bad?: boolean;
  /** Ask for a line of text, starting with this one. */
  typed?: string;
};

/** Asks something and waits for the answer: what was typed, or null for "no". */
export function useQuestion() {
  const [question, setQuestion] = useState<Question | null>(null);
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const waiting = useRef<((answer: string | null) => void) | null>(null);

  const answer = (value: string | null) => {
    setOpen(false);
    waiting.current?.(value);
    waiting.current = null;
  };
  const ask = useCallback((q: Question) => new Promise<string | null>((resolve) => {
    waiting.current?.(null);
    waiting.current = resolve;
    setQuestion(q);
    setTyped(q.typed ?? '');
    setOpen(true);
  }), []);

  const dialog = (
    <AlertDialog open={open} onOpenChange={(now) => { if (!now) answer(null); }}>
      <AlertDialogContent>
        <form className="contents" onSubmit={(e) => { e.preventDefault(); answer(typed); }}>
          <AlertDialogHeader>
            <AlertDialogTitle>{question?.title}</AlertDialogTitle>
            <AlertDialogDescription className={question?.text ? undefined : 'sr-only'}>{question?.text ?? question?.title}</AlertDialogDescription>
          </AlertDialogHeader>
          {question?.typed !== undefined && <Input autoFocus aria-label={question.title} value={typed} maxLength={100} onChange={(e) => setTyped(e.target.value)} />}
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
            <AlertDialogAction type="button" variant={question?.bad ? 'destructive' : 'default'} onClick={() => answer(typed)}>{question?.yes}</AlertDialogAction>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
  return { ask, dialog };
}
