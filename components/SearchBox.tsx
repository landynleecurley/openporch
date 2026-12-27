'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { placeLink } from '@/lib/links';
import { type SearchFields, buildSearch } from '@/lib/search';
import { useMail, useWhere } from './Mail';

const TIMES = [['', 'Any time'], ['1d', 'Last day'], ['7d', 'Last week'], ['1m', 'Last month'], ['1y', 'Last year']] as const;

/** Search, with a form for people who don't know the search words. */
export function SearchBox({ search }: { search: string }) {
  const router = useRouter();
  const mail = useMail();
  const { folder, user } = useWhere();
  const form = useRef<HTMLFormElement>(null);
  const [options, setOptions] = useState(false);

  const go = (q: string) => {
    // Searching while in Spam or Trash stays there, unless the search names a place itself.
    const name = q && (folder === 'spam' || folder === 'trash') && !/\bin:/i.test(q) ? `in:${folder} ${q}` : q;
    router.push(placeLink(name ? { user, folder: 'search', name } : { user, folder: 'inbox' }));
  };
  const written = () => {
    const f = Object.fromEntries(new FormData(form.current!)) as Record<string, string>;
    return buildSearch({ ...f, files: f.files === 'on' } as SearchFields);
  };
  const field = (name: string, label: string, control: React.ReactNode) => (
    <Field orientation="horizontal" className="grid grid-cols-[6.5rem_minmax(0,1fr)]"><FieldLabel htmlFor={`find-${name}`} className="font-normal text-muted-foreground">{label}</FieldLabel>{control}</Field>
  );
  const text = (name: keyof SearchFields, label: string, placeholder?: string) =>
    field(name, label, <Input id={`find-${name}`} name={name} autoComplete="off" autoCapitalize="none" placeholder={placeholder} className="h-8" />);

  return (
    <Popover open={options} onOpenChange={setOptions}>
      <PopoverAnchor asChild>
        <form role="search" onSubmit={(e) => { e.preventDefault(); go(String(new FormData(e.currentTarget).get('q')).trim()); }}>
          <InputGroup>
            <InputGroupAddon><Search /></InputGroupAddon>
            <InputGroupInput type="search" name="q" defaultValue={search} key={search} placeholder="Search mail" aria-label="Search mail" data-key="/" />
            <InputGroupAddon align="inline-end">
              <PopoverTrigger asChild><InputGroupButton size="icon-sm" aria-label="Search options" title="Search options"><SlidersHorizontal /></InputGroupButton></PopoverTrigger>
            </InputGroupAddon>
          </InputGroup>
        </form>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-[min(22rem,calc(100vw-1.5rem))]">
        <form ref={form} onSubmit={(e) => {
          e.preventDefault();
          setOptions(false);
          go(written());
        }}>
          <FieldGroup className="gap-2.5">
            {text('from', 'From')}
            {text('to', 'To')}
            {text('subject', 'Subject')}
            {text('words', 'Has the words')}
            {text('without', "Doesn't have")}
            {text('size', 'Larger than', '5M')}
            {field('within', 'Received', (
              <NativeSelect id="find-within" name="within" size="sm" className="w-full">{TIMES.map(([v, name]) => <NativeSelectOption key={v} value={v}>{name}</NativeSelectOption>)}</NativeSelect>
            ))}
            {field('place', 'Search in', (
              <NativeSelect id="find-place" name="place" size="sm" className="w-full">
                <NativeSelectOption value="">All mail</NativeSelectOption>
                {['inbox', 'archive', 'sent', 'starred', 'snoozed', 'spam', 'trash', 'anywhere'].map((v) => (
                  <NativeSelectOption key={v} value={v}>{v === 'anywhere' ? 'Everywhere, with spam and trash' : v[0].toUpperCase() + v.slice(1)}</NativeSelectOption>
                ))}
                {mail.labels.map((l) => <NativeSelectOption key={l.id} value={l.name.toLowerCase().replaceAll(' ', '-')}>{l.name}</NativeSelectOption>)}
              </NativeSelect>
            ))}
            <Field orientation="horizontal"><Checkbox id="find-files" name="files" /><FieldLabel htmlFor="find-files" className="font-normal">Has attachments</FieldLabel></Field>
            <Field orientation="horizontal">
              <Button type="submit" size="sm">Search</Button>
              <Button type="button" size="sm" variant="outline" onClick={() => router.push(`/mail/settings/organizing?filter=${encodeURIComponent(written())}`)}>Create a filter</Button>
            </Field>
          </FieldGroup>
        </form>
      </PopoverContent>
    </Popover>
  );
}
