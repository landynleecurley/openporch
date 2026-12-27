'use client';

import { useState, useTransition } from 'react';
import { newInboundKeyAction } from '@/app/actions';
import { CopyButton } from './CopyButton';

export function InboundKey({ exists }: { exists: boolean }) {
  const [key, setKey] = useState('');
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  if (key) {
    return (
      <>
        <code>{key}</code>
        <CopyButton text={key}>Copy</CopyButton>
        <small>Copy it now. It isn&apos;t shown again.</small>
      </>
    );
  }
  const make = () => {
    if (exists && !confirm('Make a new key? Mail stops arriving here until you put the new key in the Worker.')) return;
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
      <button type="button" className="btn btn-small" disabled={pending} onClick={make}>
        {exists ? 'Make a new key' : 'Make a key'}
      </button>
      {failed && <small role="alert" className="error">That didn&apos;t work. Reload the page and try again.</small>}
    </>
  );
}
