'use client';

import { useEffect, useState } from 'react';
import { ImageUp } from 'lucide-react';
import { LOGO_TYPES, MAX_LOGO_BYTES, fileSize } from '@/lib/text';

/** `undefined` keeps the saved logo and `null` goes back to OpenPorch's. */
export type LogoChoice = File | null | undefined;

export function LogoField({ saved, choice, onChoose }: {
  saved: string | null; choice: LogoChoice; onChoose: (choice: LogoChoice) => void;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  const src = choice === undefined ? saved : choice && preview;

  const choose = (file: File | undefined) => {
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) return setError('Choose a PNG, JPG, WebP or SVG picture.');
    if (file.size > MAX_LOGO_BYTES) return setError(`That picture is ${fileSize(file.size)}. Logos can be up to 500 KB.`);
    setError('');
    setPreview(URL.createObjectURL(file));
    onChoose(file);
  };

  return (
    <div className="field">
      <span id="logo-label">Your logo</span>
      {src && (
        <div className="logo-tests">
          {/* eslint-disable @next/next/no-img-element -- a picture still on this computer */}
          <span><img src={src} alt="Your logo on a light background" /></span>
          <span><img src={src} alt="Your logo on a dark background" /></span>
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      )}
      <div className="logo-buttons">
        <label className="btn attach">
          <ImageUp size={16} aria-hidden />
          {src ? 'Change picture' : 'Choose a picture'}
          <input type="file" className="sr" accept={LOGO_TYPES.join()} aria-describedby="logo-label"
            onChange={(e) => {
              choose(e.target.files?.[0]);
              e.target.value = '';
            }} />
        </label>
        {src && (
          <button type="button" className="btn" onClick={() => { setError(''); onChoose(saved ? null : undefined); }}>
            Remove
          </button>
        )}
      </div>
      {error && <small role="alert" className="error">{error}</small>}
      <small>It replaces the OpenPorch logo at the top of your mail and on the sign-in page. PNG, JPG, WebP or SVG, up to 500 KB.</small>
    </div>
  );
}
