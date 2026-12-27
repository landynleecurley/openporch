'use client';

import { useEffect, useState } from 'react';
import { ImageUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldTitle } from '@/components/ui/field';
import { LOGO_TYPES, MAX_LOGO_BYTES, fileSize } from '@/lib/text';
import { FileButton } from './FileButton';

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
    <Field>
      <FieldTitle>Your logo</FieldTitle>
      {src && (
        <div className="grid grid-cols-2 overflow-hidden rounded-md border *:grid *:h-24 *:place-items-center *:p-5 [&_img]:h-full [&_img]:min-h-0 [&_img]:max-w-full [&_img]:object-contain">
          {/* eslint-disable @next/next/no-img-element -- a picture still on this computer */}
          <span className="bg-[#f1f0ea]"><img src={src} alt="Your logo on a light background" /></span>
          <span className="bg-[#151714]"><img src={src} alt="Your logo on a dark background" /></span>
          {/* eslint-enable @next/next/no-img-element */}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <FileButton label={src ? 'Change picture' : 'Choose a picture'} icon={<ImageUp />} variant="outline" accept={LOGO_TYPES.join()} onFiles={([file]) => choose(file)} />
        {src && <Button type="button" variant="ghost" onClick={() => { setError(''); onChoose(saved ? null : undefined); }}>Remove</Button>}
      </div>
      {error && <FieldError>{error}</FieldError>}
      <FieldDescription>It replaces the OpenPorch logo at the top of your mail and on the sign-in page. PNG, JPG, WebP or SVG, up to 500 KB.</FieldDescription>
    </Field>
  );
}
