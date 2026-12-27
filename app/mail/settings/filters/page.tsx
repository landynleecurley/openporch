import type { Metadata } from 'next';
import { Filters } from '@/components/settings/Filters';
import { SettingsPage } from '@/components/settings/Page';
import { requireUser } from '@/lib/auth';
import { getFilters } from '@/lib/rules';

export const metadata: Metadata = { title: 'Filters' };

export default async function FiltersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const [{ filter }, filters] = await Promise.all([searchParams, getFilters()]);
  const wanted = typeof filter === 'string' ? filter.slice(0, 500) : '';
  return <SettingsPage slug="filters"><Filters key={wanted} filters={filters} wanted={wanted} /></SettingsPage>;
}
