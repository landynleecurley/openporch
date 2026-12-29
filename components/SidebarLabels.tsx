'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { EllipsisVertical, Pencil, Plus, Trash2 } from 'lucide-react';
import { deleteLabelAction, saveLabelAction } from '@/app/actions';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarGroup, SidebarGroupAction, SidebarGroupLabel, SidebarMenu, SidebarMenuAction, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { placeLink } from '@/lib/links';
import { COLORS, type Color, type Count, type Label, total } from '@/lib/types';
import { Dot } from './LabelChip';
import { useMail, useWhere } from './Mail';
import { SidebarItem } from './SidebarItem';

/** Your labels, each with a menu to change it. On touch screens that's done in Settings. */
export function SidebarLabels({ counts, address }: { counts: Count[]; address?: string }) {
  const { labels, label: put, prompt, confirm, toast } = useMail();
  const { folder, name: at, user } = useWhere();
  const router = useRouter();
  const link = (name: string) => placeLink({ user, folder: 'label', name });
  const here = (l: Label) => folder === 'label' && at?.toLowerCase() === l.name.toLowerCase();

  const save = async (id: string | null, name: string, color: Color) => {
    const result = await saveLabelAction(id, name, color).catch(() => ({ error: "That didn't save. Try again." }));
    if (result.error !== undefined) toast({ text: result.error, bad: true });
    return result.error === undefined;
  };
  const make = async () => {
    const name = await prompt({ title: 'New label', typed: '', yes: 'Create' });
    if (name !== null) await save(null, name, COLORS[labels.length % (COLORS.length - 1)]);
  };
  const rename = async (l: Label) => {
    const name = (await prompt({ title: 'Rename label', typed: l.name, yes: 'Save' }))?.trim();
    // Its address has the name in it.
    if (name && name !== l.name && (await save(l.id, name, l.color)) && here(l)) router.replace(link(name));
  };
  const remove = async (l: Label) => {
    if (!(await confirm({ title: `Delete the label "${l.name}"?`, text: 'The mail stays.', yes: 'Delete', bad: true }))) return;
    if (here(l)) router.replace(placeLink({ user, folder: 'inbox' }));
    await deleteLabelAction(l.id).catch(() => toast({ text: "That didn't work. Try again.", bad: true }));
  };

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Labels</SidebarGroupLabel>
      {labels.length > 0 && (
        <SidebarGroupAction asChild className="right-11 max-lg:top-2 max-lg:size-8 lg:hidden pointer-coarse:flex">
          <Link href="/mail/settings/labels" prefetch={false} aria-label="Manage labels"><Pencil /></Link>
        </SidebarGroupAction>
      )}
      <SidebarGroupAction aria-label="New label" title="New label" className="max-lg:top-2 max-lg:right-2 max-lg:size-8" onClick={() => void make()}><Plus /></SidebarGroupAction>
      <SidebarMenu>
        {labels.map((l) => (
          <SidebarItem key={l.id} href={link(l.name)} name={l.name} icon={<Dot color={l.color} />} active={here(l)}
            count={total(counts, 'label', address, l.id)} onThread={(id) => put([id], l.id, true)}>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <SidebarMenuAction showOnHover aria-label={`Change the label ${l.name}`} title="Change" className="max-lg:hidden pointer-coarse:hidden"><EllipsisVertical /></SidebarMenuAction>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="right" align="start" className="min-w-40">
                <DropdownMenuItem onSelect={() => void rename(l)}><Pencil />Rename</DropdownMenuItem>
                <DropdownMenuItem variant="destructive" onSelect={() => void remove(l)}><Trash2 />Delete</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs text-muted-foreground">Color</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={l.color} onValueChange={(color) => void save(l.id, l.name, color as Color)}>
                  {COLORS.map((c) => <DropdownMenuRadioItem key={c} value={c}><Dot color={c} />{c[0].toUpperCase() + c.slice(1)}</DropdownMenuRadioItem>)}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarItem>
        ))}
        {labels.length === 0 && (
          <SidebarMenuItem className="group-data-[collapsible=icon]:hidden">
            <SidebarMenuButton className="text-muted-foreground max-lg:h-10" onClick={() => void make()}><Plus /><span>Make a label</span></SidebarMenuButton>
          </SidebarMenuItem>
        )}
      </SidebarMenu>
    </SidebarGroup>
  );
}
