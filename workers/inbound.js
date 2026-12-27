/*
 * Cloudflare Email Worker: hands every email for the domain to OpenPorch, and
 * with a Cron Trigger of 0,30 * * * * gets scheduled email sent on time.
 * It runs on Cloudflare. Paste it into a Worker, point the routing rules at
 * it, and set these variables there:
 *   INBOUND_URL           https://<the app>/api/inbound
 *   INBOUND_EMAIL_SECRET  the key made on the Settings page (add it as a secret)
 *   BACKUP_TO             a mailbox elsewhere that gets a copy of everything,
 *                         verified under Email Routing > Destination addresses
 */

// Vercel takes a little over 4 MB. Bigger emails lose the end of their files
// here; the backup copy is always complete.
const MAX_BYTES = 4_000_000;

async function readUpTo(stream, max) {
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  while (size < max) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = value.subarray(0, max - size);
    chunks.push(chunk);
    size += chunk.length;
  }
  await reader.cancel();
  return new Blob(chunks).arrayBuffer();
}

async function saveToApp(message, env) {
  const res = await fetch(env.INBOUND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.INBOUND_EMAIL_SECRET}`,
      'Content-Type': 'message/rfc822',
      'X-Envelope-To': message.to,
      'X-Truncated': message.rawSize > MAX_BYTES ? '1' : '0',
    },
    body: await readUpTo(message.raw, MAX_BYTES),
    redirect: 'manual',
  });
  if (!res.ok) throw new Error(`App answered ${res.status}`);
}

const inbound = {
  async email(message, env) {
    // Independent, so the copy still arrives while the app is down.
    const [saved, copied] = await Promise.allSettled([
      saveToApp(message, env),
      message.forward(env.BACKUP_TO),
    ]);
    if (copied.status === 'rejected') console.error('Backup copy failed', copied.reason);
    // Throwing asks the sending server to try again later. The backup may get
    // the email twice then, which beats the app never getting it.
    if (saved.status === 'rejected') throw saved.reason;
  },

  async scheduled(event, env) {
    const res = await fetch(new URL('/api/tick', env.INBOUND_URL), {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.INBOUND_EMAIL_SECRET}` },
      redirect: 'manual',
    });
    if (!res.ok) throw new Error(`App answered ${res.status}`);
  },
};

export default inbound;
