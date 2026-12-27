import type { Metadata } from 'next';
import { OrganizingSettings } from '@/components/OrganizingSettings';
import { requireUser } from '@/lib/auth';
import { getFilters, getSpamSenders } from '@/lib/rules';

export const metadata: Metadata = { title: 'Labels and filters' };

export default async function OrganizingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await requireUser();
  const [{ filter }, filters, blocked] = await Promise.all([searchParams, getFilters(), getSpamSenders()]);
  const wanted = typeof filter === 'string' ? filter.slice(0, 500) : '';
  return <OrganizingSettings key={wanted} filters={filters} blocked={blocked} wanted={wanted} />;
}
