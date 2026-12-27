'use client';

import { useState, useTransition } from 'react';
import { newInboundKeyAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { CopyButton } from './CopyButton';
import { useQuestion } from './useQuestion';

export function InboundKey({ exists }: { exists: boolean }) {
  const { ask, dialog } = useQuestion();
  const [key, setKey] = useState('');
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  if (key) {
    return (
      <>
        <code>{key}</code>
        <CopyButton text={key}>Copy</CopyButton>
        <small className="w-full">Copy it now. It isn&apos;t shown again.</small>
      </>
    );
  }
  const make = async () => {
    if (exists && (await ask({ title: 'Make a new key?', text: 'Mail stops arriving here until you put the new key in the Worker.', yes: 'Make a new key' })) === null) return;
    start(async () => {
      try {
        setFailed(false);
        setKey(await newInboundKeyAction());
      } catch {
        setFailed(true);
      }
    });
  };
  return (
    <>
      <span>{exists ? 'A key is set.' : 'No key yet.'}</span>
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={() => void make()}>
        {exists ? 'Make a new key' : 'Make a key'}
      </Button>
      {dialog}
      {failed && <small role="alert" className="w-full text-destructive">That didn&apos;t work. Reload the page and try again.</small>}
    </>
  );
}
