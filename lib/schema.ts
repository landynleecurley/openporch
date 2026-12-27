/** Safe to run again: everything is created only if it's missing. */
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS threads (
    id        uuid PRIMARY KEY,
    address   text NOT NULL,
    subject   text NOT NULL,
    who       text NOT NULL,
    snippet   text NOT NULL,
    folder    text NOT NULL CHECK (folder IN ('inbox', 'archive', 'sent', 'trash')),
    unread    boolean NOT NULL DEFAULT false,
    starred   boolean NOT NULL DEFAULT false,
    has_sent  boolean NOT NULL DEFAULT false,
    last_at   timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS threads_folder ON threads (folder, last_at DESC)`,
  `CREATE TABLE IF NOT EXISTS messages (
    id          uuid PRIMARY KEY,
    thread_id   uuid NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    outgoing    boolean NOT NULL,
    from_name   text NOT NULL,
    from_addr   text NOT NULL,
    reply_to    text,
    to_addrs    text NOT NULL,
    cc_addrs    text NOT NULL DEFAULT '',
    subject     text NOT NULL,
    body_text   text NOT NULL,
    body_html   text,
    message_id  text NOT NULL,
    refs        text NOT NULL DEFAULT '',
    suspicious  boolean NOT NULL DEFAULT false,
    created_at  timestamptz NOT NULL DEFAULT now(),
    UNIQUE (outgoing, message_id)
  )`,
  `CREATE INDEX IF NOT EXISTS messages_thread ON messages (thread_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS messages_message_id ON messages (message_id)`,
  `CREATE TABLE IF NOT EXISTS attachments (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id  uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
    name        text NOT NULL,
    type        text NOT NULL,
    size        integer NOT NULL,
    content_id  text,
    data        bytea
  )`,
  `CREATE INDEX IF NOT EXISTS attachments_message ON attachments (message_id)`,
  // One row, written from the Settings page. Empty columns fall back to the environment.
  `CREATE TABLE IF NOT EXISTS settings (
    id            integer PRIMARY KEY CHECK (id = 1),
    name          text,
    addresses     text,
    account_id    text,
    token         text,
    inbound_hash  text,
    logo          bytea,
    logo_type     text,
    logo_version  text
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash  text PRIMARY KEY,
    expires_at  timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS login_failures (
    ip          text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
  )`,
];
