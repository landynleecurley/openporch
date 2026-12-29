'use client';

import { ImageUp } from 'lucide-react';
import { savePictureAction } from '@/app/actions';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError } from '@/components/ui/field';
import { LOGO_TYPES, MAX_PICTURE_BYTES, fileSize } from '@/lib/text';
import { FileButton } from '../FileButton';
import { Section } from '../Section';
import { useSave } from './Save';

/** Your own logo, shown on both the light and the dark background. */
export function LogoField({ logo }: { logo: string | null }) {
  const { save, pending, error, setError } = useSave();
  const choose = (file: File | undefined) => {
    if (!file || pending) return;
    if (!LOGO_TYPES.includes(file.type)) return setError('Choose a PNG, JPG, WebP or SVG picture.');
    if (file.size > MAX_PICTURE_BYTES) return setError(`That picture is ${fileSize(file.size)}. Logos can be up to 500 KB.`);
    save(() => savePictureAction('logo', file), { done: 'Logo saved.' });
  };
  return (
    <Section id="logo" title="Logo" about="It replaces the OpenPorch logo at the top of your mail and on the sign-in page.">
      <Field>
        {logo && (
          <div className="grid grid-cols-2 overflow-hidden rounded-md border *:grid *:h-24 *:place-items-center *:p-5 [&_img]:h-full [&_img]:min-h-0 [&_img]:max-w-full [&_img]:object-contain">
            {/* eslint-disable @next/next/no-img-element -- already the right size */}
            <span className="bg-[#f1f0ea]"><img src={logo} alt="Your logo on a light background" /></span>
            <span className="bg-[#151714]"><img src={logo} alt="Your logo on a dark background" /></span>
            {/* eslint-enable @next/next/no-img-element */}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <FileButton label={pending ? 'Saving…' : logo ? 'Change logo' : 'Choose a logo'} icon={<ImageUp />} variant="outline" accept={LOGO_TYPES.join()} onFiles={([file]) => choose(file)} />
          {logo && <Button type="button" variant="ghost" disabled={pending} onClick={() => save(() => savePictureAction('logo', null), { done: 'Logo removed.' })}>Remove</Button>}
        </div>
        {error && <FieldError>{error}</FieldError>}
        <FieldDescription>PNG, JPG, WebP or SVG, up to 500 KB.</FieldDescription>
      </Field>
    </Section>
  );
}
