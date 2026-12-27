'use client';

import { useState } from 'react';
import { saveProfileAction } from '@/app/actions';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useAddresses } from '../AddressField';
import { LogoField, type LogoChoice } from '../LogoField';
import { Section } from '../Section';
import { Fresh, SaveBar, useSave } from './Save';

type Props = { name: string; addresses: string[]; logo: string | null };

export const Profile = (props: Props) => <Fresh>{(again) => <Form {...props} onDiscard={again} />}</Fresh>;

function Form({ name: saved, addresses, logo, onDiscard }: Props & { onDiscard: () => void }) {
  const [name, setName] = useState(saved);
  const [picture, setPicture] = useState<LogoChoice>(undefined);
  const { save, pending, error, setError } = useSave();
  const { take, field, changed } = useAddresses(addresses, setError, true);

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => {
      e.preventDefault();
      const all = take();
      if (pending || !all) return;
      const data = new FormData();
      data.set('name', name);
      data.set('addresses', all.join(','));
      if (picture !== undefined) data.set('logo', picture ?? 'remove');
      save(() => saveProfileAction(data), { then: () => setPicture(undefined) });
    }}>
      <Section id="name" title="Your name">
        <Field>
          <FieldLabel htmlFor="your-name" className="sr-only">Your name</FieldLabel>
          <Input id="your-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" />
          <FieldDescription>People you email see this next to your address.</FieldDescription>
        </Field>
      </Section>
      <Section id="addresses" title="Addresses">{field}</Section>
      <Section id="logo" title="Logo" about="It replaces the OpenPorch logo at the top of your mail and on the sign-in page.">
        <LogoField saved={logo} choice={picture} onChoose={setPicture} />
      </Section>
      <SaveBar dirty={name !== saved || changed || picture !== undefined} pending={pending} error={error} onDiscard={onDiscard} />
    </form>
  );
}
