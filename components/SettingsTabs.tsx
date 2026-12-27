'use client';

import { usePathname } from 'next/navigation';
import { LinkTabs } from './LinkTabs';

const TABS = [
  { href: '/mail/settings', name: 'Domain' }, { href: '/mail/settings/general', name: 'General' },
  { href: '/mail/settings/writing', name: 'Writing' }, { href: '/mail/settings/organizing', name: 'Labels and filters' },
];

export const SettingsTabs = () => <LinkTabs label="Settings" tabs={TABS} current={usePathname()} />;
