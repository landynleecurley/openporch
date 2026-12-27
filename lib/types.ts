export const FOLDERS = ['inbox', 'starred', 'sent', 'archive', 'trash'] as const;
export type Folder = (typeof FOLDERS)[number];

export type ThreadRow = {
  id: string;
  address: string;
  subject: string;
  who: string;
  snippet: string;
  folder: 'inbox' | 'archive' | 'sent' | 'trash';
  unread: boolean;
  starred: boolean;
  /** Only in lists. */
  hasFiles?: boolean;
  /** Milliseconds since 1970. */
  at: number;
};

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
  subject: string;
  text: string;
  html: string | null;
  messageId: string;
  refs: string;
  suspicious: boolean;
  at: number;
  attachments: AttachmentRow[];
};
