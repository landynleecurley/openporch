'use client';

import { useState } from 'react';
import { saveProfileAction } from '@/app/actions';
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { useAddresses } from '../AddressField';
import { Section } from '../Section';
import { Fresh, SaveBar, useSave } from './Save';

type Props = { name: string; addresses: string[] };

export const Profile = (props: Props) => <Fresh>{(again) => <Form {...props} onDiscard={again} />}</Fresh>;

function Form({ name: saved, addresses, onDiscard }: Props & { onDiscard: () => void }) {
  const [name, setName] = useState(saved);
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
      save(() => saveProfileAction(data));
    }}>
      <Section id="name" title="Your name">
        <Field>
          <FieldLabel htmlFor="your-name" className="sr-only">Your name</FieldLabel>
          <Input id="your-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoComplete="name" />
          <FieldDescription>People you email see this next to your address.</FieldDescription>
        </Field>
      </Section>
      <Section id="addresses" title="Addresses">{field}</Section>
      <SaveBar dirty={name !== saved || changed} pending={pending} error={error} onDiscard={onDiscard} />
    </form>
  );
}
