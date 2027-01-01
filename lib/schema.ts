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
  // The password chosen during setup. Not used when APP_PASSWORD_HASH is set.
  `CREATE TABLE IF NOT EXISTS owner (
    id             integer PRIMARY KEY CHECK (id = 1),
    password_hash  text NOT NULL,
    totp_secret    text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS login_failures (
    ip          text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
  )`,

  // Added after the first version.
  `ALTER TABLE threads ADD COLUMN IF NOT EXISTS muted boolean NOT NULL DEFAULT false`,
  `ALTER TABLE threads ADD COLUMN IF NOT EXISTS snoozed_until timestamptz`,
  // When it went to the trash or spam, which are emptied after 30 days.
  `ALTER TABLE threads ADD COLUMN IF NOT EXISTS binned_at timestamptz`,
  `ALTER TABLE threads DROP CONSTRAINT IF EXISTS threads_folder_check`,
  `ALTER TABLE threads ADD CONSTRAINT threads_folder_check
     CHECK (folder IN ('inbox', 'archive', 'sent', 'spam', 'trash'))`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS bcc_addrs text NOT NULL DEFAULT ''`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS unsubscribe text`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS unsubscribe_click boolean NOT NULL DEFAULT false`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS headers text`,
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS undelivered text NOT NULL DEFAULT ''`,
  // Why an email looks like spam, as names from lib/spam.ts.
  `ALTER TABLE messages ADD COLUMN IF NOT EXISTS signs text NOT NULL DEFAULT ''`,
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS prefs jsonb`,
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS last_tick timestamptz`,
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS photo bytea`,
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS photo_type text`,
  `ALTER TABLE settings ADD COLUMN IF NOT EXISTS photo_version text`,
  // What Settings shows about each device that's signed in.
  `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS device text NOT NULL DEFAULT ''`,
  `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS place text NOT NULL DEFAULT ''`,
  `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS created_at timestamptz`,
  `ALTER TABLE sessions ADD COLUMN IF NOT EXISTS seen_at timestamptz`,
  `CREATE TABLE IF NOT EXISTS labels (
    id     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name   text NOT NULL,
    color  text NOT NULL
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS labels_name ON labels (lower(name))`,
  `CREATE TABLE IF NOT EXISTS thread_labels (
    thread_id  uuid NOT NULL REFERENCES threads(id) ON DELETE CASCADE,
    label_id   uuid NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
    PRIMARY KEY (thread_id, label_id)
  )`,
  `CREATE INDEX IF NOT EXISTS thread_labels_label ON thread_labels (label_id)`,
  `CREATE TABLE IF NOT EXISTS filters (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    query       text NOT NULL,
    actions     jsonb NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE TABLE IF NOT EXISTS spam_senders (address text PRIMARY KEY)`,
  // People whose mail you said isn't spam.
  `CREATE TABLE IF NOT EXISTS good_senders (address text PRIMARY KEY)`,
  `CREATE TABLE IF NOT EXISTS templates (
    id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name     text NOT NULL,
    subject  text NOT NULL,
    html     text NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS drafts (
    id          uuid PRIMARY KEY,
    kind        text NOT NULL CHECK (kind IN ('new', 'reply', 'forward')),
    thread_id   uuid REFERENCES threads(id) ON DELETE CASCADE,
    quote_of    uuid REFERENCES messages(id) ON DELETE SET NULL,
    quote       boolean NOT NULL DEFAULT true,
    from_addr   text NOT NULL,
    to_addrs    text NOT NULL,
    cc_addrs    text NOT NULL,
    bcc_addrs   text NOT NULL,
    subject     text NOT NULL,
    html        text NOT NULL,
    state       text NOT NULL DEFAULT 'draft' CHECK (state IN ('draft', 'queued', 'sending', 'failed')),
    send_at     timestamptz,
    error       text,
    updated_at  timestamptz NOT NULL DEFAULT now()
  )`,
  `CREATE INDEX IF NOT EXISTS drafts_thread ON drafts (thread_id)`,
  `CREATE TABLE IF NOT EXISTS draft_files (
    id          uuid PRIMARY KEY,
    draft_id    uuid NOT NULL REFERENCES drafts(id) ON DELETE CASCADE,
    name        text NOT NULL,
    type        text NOT NULL,
    content_id  text,
    data        bytea NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS draft_files_draft ON draft_files (draft_id)`,
  // Other ways to sign in. The public key is no secret: only your device has the other half.
  `CREATE TABLE IF NOT EXISTS passkeys (
    id          text PRIMARY KEY,
    public_key  text NOT NULL,
    counter     bigint NOT NULL,
    origin      text NOT NULL,
    name        text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    used_at     timestamptz
  )`,
  // What a device was asked to sign, for a few minutes.
  `CREATE TABLE IF NOT EXISTS passkey_challenges (
    challenge   text PRIMARY KEY,
    session     text NOT NULL,
    expires_at  timestamptz NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS vacation_replies (
    address  text PRIMARY KEY,
    sent_at  timestamptz NOT NULL DEFAULT now()
  )`,
];
