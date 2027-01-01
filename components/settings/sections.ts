import {
  Ban, Bell, CircleUser, FileText, Filter, Globe, HardDrive, MailOpen, Palette, PenLine, Plane, ShieldCheck, Signature, Tag, type LucideIcon,
} from 'lucide-react';

/** One thing you can change: what it's called, where it is on its page, and other words people look for it with. */
type Item = [name: string, id: string, words?: string];
export type SettingsSection = { slug: string; name: string; icon: LucideIcon; about: string; items: Item[] };

/** Everything in Settings, for the menu and its search. */
export const GROUPS: { name: string; sections: SettingsSection[] }[] = [
  { name: 'Account', sections: [
    { slug: 'profile', name: 'Profile and addresses', icon: CircleUser, about: 'Who your mail comes from.', items: [
      ['Photo', 'photo', 'avatar profile picture image'], ['Your name', 'name', 'display sender from'], ['Addresses', 'addresses', 'alias account email default'],
    ] },
    { slug: 'security', name: 'Password and security', icon: ShieldCheck, about: 'How you sign in, and where.', items: [
      ['Password', 'password', 'change login'], ['Authenticator app', 'authenticator', '2fa two-factor two-step code totp verification'], ['Passkeys', 'passkeys', 'fingerprint face touch id security key biometric passwordless webauthn'], ['Signed-in devices', 'devices', 'sessions sign out log out phone computer'],
    ] },
  ] },
  { name: 'Mail', sections: [
    { slug: 'appearance', name: 'Appearance', icon: Palette, about: 'How your mail looks.', items: [
      ['Theme', 'theme', 'dark mode light night colors'], ['List spacing', 'spacing', 'density compact comfortable size'], ['Logo', 'logo', 'brand picture image'],
    ] },
    { slug: 'reading', name: 'Reading', icon: MailOpen, about: 'What happens when you open and sort mail.', items: [
      ['Show pictures automatically', 'pictures', 'images remote tracking privacy'], ['Keep newsletters apart', 'newsletters', 'mailing lists tab inbox categories promotions'],
      ['After archiving or deleting', 'next', 'auto-advance next conversation list'], ['Keyboard shortcuts', 'shortcuts', 'keys hotkeys'],
    ] },
    { slug: 'writing', name: 'Writing', icon: PenLine, about: 'What happens when you write and send.', items: [
      ['Undo send', 'undo', 'unsend recall cancel delay'], ['Main reply button', 'reply', 'reply all everyone default'], ['Email links', 'links', 'mailto default app'],
    ] },
    { slug: 'signatures', name: 'Signatures', icon: Signature, about: 'Added to the end of what you write.', items: [['Signature', 'signature', 'footer sign-off']] },
    { slug: 'templates', name: 'Templates', icon: FileText, about: 'Write something once and use it again.', items: [['Templates', 'templates', 'canned responses snippets saved replies']] },
    { slug: 'vacation', name: 'Vacation reply', icon: Plane, about: "Answers people for you while you're away.", items: [['Vacation reply', 'vacation', 'out of office away auto-reply autoresponder holiday']] },
    { slug: 'notifications', name: 'Notifications', icon: Bell, about: 'How you hear about new mail.', items: [
      ['New mail notifications', 'new-mail', 'alerts desktop push browser'], ['Home screen', 'home-screen', 'install app phone pwa'],
    ] },
  ] },
  { name: 'Sorting', sections: [
    { slug: 'labels', name: 'Labels', icon: Tag, about: 'Put them on conversations to find them again.', items: [['Labels', 'labels', 'folders tags categories colors']] },
    { slug: 'filters', name: 'Filters', icon: Filter, about: 'Do something to every new email that matches a search.', items: [['Filters', 'filters', 'rules sort automatic']] },
    { slug: 'blocked', name: 'Spam and blocking', icon: Ban, about: 'What goes to Spam, and what never does.', items: [
      ['Check new mail for spam', 'check', 'junk phishing scam fake suspicious detection'], ['Blocked senders', 'blocked', 'junk block domain allow allowed safe never spam'],
    ] },
  ] },
  { name: 'Your copy', sections: [
    { slug: 'domain', name: 'Domains and sending', icon: Globe, about: 'How your mail gets in and out.', items: [
      ['Domain check', 'domains', 'dns mx spf dkim dmarc health deliverability'], ['Cloudflare account', 'sending', 'token api key smtp'], ['Receiving', 'receiving', 'worker timer cron key scheduled'],
    ] },
    { slug: 'data', name: 'Storage and export', icon: HardDrive, about: 'What you keep here, and how to take it with you.', items: [
      ['Storage', 'storage', 'space size quota usage full'], ['Export your mail', 'export', 'download backup mbox takeout leave'],
    ] },
  ] },
];

export const SECTIONS = GROUPS.flatMap((g) => g.sections);

/** The settings that every typed word is found in, by name first. */
export function findSettings(typed: string): { name: string; section: SettingsSection; href: string }[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const all = SECTIONS.flatMap((section) => section.items.map(([name, id, more = '']) => ({
    name, section, href: `/mail/settings/${section.slug}#${id}`, title: name.toLowerCase(), text: `${name} ${section.name} ${more}`.toLowerCase(),
  })));
  const rank = (title: string) => (title.startsWith(words[0]) ? 0 : title.includes(words[0]) ? 1 : 2);
  return all.filter((s) => words.every((w) => s.text.includes(w))).toSorted((a, b) => rank(a.title) - rank(b.title));
}
