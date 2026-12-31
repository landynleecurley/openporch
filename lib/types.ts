/** The lists in the sidebar. Labels have lists too. */
export const VIEWS = ['inbox', 'starred', 'snoozed', 'sent', 'drafts', 'scheduled', 'archive', 'all', 'spam', 'trash'] as const;
export type View = (typeof VIEWS)[number];

export const COLORS = ['green', 'blue', 'purple', 'pink', 'red', 'orange', 'yellow', 'gray'] as const;
export type Color = (typeof COLORS)[number];
export type Label = { id: string; name: string; color: Color };

export type ThreadRow = {
  id: string;
  address: string;
  subject: string;
  who: string;
  snippet: string;
  folder: 'inbox' | 'archive' | 'sent' | 'spam' | 'trash';
  unread: boolean;
  starred: boolean;
  muted: boolean;
  /** Milliseconds since 1970, like every time here. Kept after it's back, to say why it returned. */
  snoozedUntil: number | null;
  labels: Label[];
  at: number;
  /** These three are only in lists. */
  hasFiles?: boolean;
  hasDraft?: boolean;
  count?: number;
};

/** What a change to a conversation replaced, so it can be undone. */
export type ThreadState = Pick<ThreadRow, 'id' | 'folder' | 'unread' | 'starred' | 'muted' | 'snoozedUntil'>;

export type AttachmentRow = {
  id: string;
  messageId: string;
  name: string;
  type: string;
  size: number;
  contentId: string | null;
  saved: boolean;
  /** The beginning of a text file, for its preview. */
  start?: string;
};

export type MessageRow = {
  id: string;
  outgoing: boolean;
  fromName: string;
  fromAddr: string;
  replyTo: string | null;
  toAddrs: string;
  ccAddrs: string;
  bccAddrs: string;
  subject: string;
  text: string;
  html: string | null;
  messageId: string;
  refs: string;
  /** Shown with a warning, whatever folder it's in. */
  suspicious: boolean;
  /** Why it looks like spam. `explain` in lib/spam.ts puts them into words. */
  signs: string;
  /** The sender's List-Unsubscribe header, when there is one, and whether one click is enough. */
  unsubscribe: string | null;
  unsubscribeClick: boolean;
  /** Who an email of ours didn't reach. */
  undelivered: string;
  /** Only loaded for "Show original". */
  headers?: string | null;
  at: number;
  attachments: AttachmentRow[];
};

export type DraftFile = { id: string; name: string; type: string; size: number };

export type DraftKind = 'new' | 'reply' | 'forward';

export type Draft = {
  id: string;
  kind: DraftKind;
  threadId: string | null;
  /** The email being answered or forwarded. */
  quoteOf: string | null;
  /** Whether that email is included underneath. */
  quote: boolean;
  from: string;
  to: string;
  cc: string;
  bcc: string;
  subject: string;
  html: string;
  /** `queued` waits for `sendAt`, `failed` has an `error`. */
  state: 'draft' | 'queued' | 'sending' | 'failed';
  sendAt: number | null;
  error: string | null;
  at: number;
  files: DraftFile[];
};

export type Template = { id: string; name: string; subject: string; html: string };

export type FilterActions = {
  label?: string;
  archive?: boolean;
  read?: boolean;
  star?: boolean;
  trash?: boolean;
  spam?: boolean;
  neverSpam?: boolean;
};
/** `query` is written like a search. */
export type Filter = { id: string; query: string; actions: FilterActions };

export type Vacation = {
  on: boolean;
  start: number | null;
  end: number | null;
  subject: string;
  html: string;
  /** Only answer people who have been written to before. */
  knownOnly: boolean;
};

export type Prefs = {
  /** How long a sent email can be taken back, in seconds. */
  undo: number;
  theme: 'system' | 'light' | 'dark';
  density: 'comfortable' | 'compact';
  shortcuts: boolean;
  /** Reply to everyone unless told otherwise. */
  replyAll: boolean;
  /** After archiving or deleting, open the next conversation instead of the list. */
  next: boolean;
  /** Newsletters and other mailing lists get their own tab in the inbox. */
  tabs: boolean;
  /** Whether pictures in emails load without asking. Never in spam or suspicious emails. */
  pictures: boolean;
  /** Look for signs of spam in new mail. */
  spamCheck: boolean;
  /** Whether a phone has offered to install the app. It does so once. */
  askedInstall: boolean;
  signatures: Record<string, string>;
  vacation: Vacation;
};

/** How many are unread or waiting, by address. `label` is empty except for labels. */
export type Count = { kind: 'inbox' | 'label' | 'lists' | 'spam' | 'drafts' | 'scheduled'; address: string; label: string; n: number };

/** For one address, or for all of them. */
export const total = (counts: Count[], kind: Count['kind'], address?: string, label = '') =>
  counts.reduce((sum, c) => (c.kind === kind && c.label === label && (!address || c.address === address) ? sum + c.n : sum), 0);
