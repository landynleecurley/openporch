import 'server-only';
import { lookup } from 'node:dns';
import { request } from 'node:https';
import { isIP } from 'node:net';
import { DEMO } from './config';
import { query } from './db';
import { isPublic } from './domain';
import { sendDue } from './drafts';
import { cleanHtml, writtenText } from './html';
import { emptyOldBins } from './mailbox';
import { send } from './send';
import { getSettings } from './settings';
import { replySubject } from './text';

/** Everything that happens by itself. Runs every half hour from Cloudflare, and whenever the app is open. */
export async function tick(): Promise<void> {
  await sendDue();
  await emptyOldBins();
}

/**
 * Answers an email while you're away: each person at most once every four
 * days, so two automatic replies can't answer each other forever.
 */
export async function answerWhileAway(email: { from: string; to: string; subject: string; messageId: string; refs: string[] }): Promise<void> {
  const { addresses, prefs: { vacation: v } } = await getSettings();
  const now = Date.now();
  const from = email.from.toLowerCase();
  if (!v.on || (v.start && now < v.start) || (v.end && now >= v.end) || addresses.includes(from)) return;
  if (v.knownOnly) {
    const known = await query(
      `SELECT 1 FROM messages WHERE outgoing AND $1 = ANY(regexp_split_to_array(lower(to_addrs || ',' || cc_addrs || ',' || bcc_addrs), '[,[:space:]]+')) LIMIT 1`,
      [from],
    );
    if (known.length === 0) return;
  }
  const claimed = await query(
    `INSERT INTO vacation_replies AS r (address) VALUES ($1)
     ON CONFLICT (address) DO UPDATE SET sent_at = now() WHERE r.sent_at < now() - interval '4 days' RETURNING 1`,
    [from],
  );
  if (claimed.length === 0) return;
  const html = cleanHtml(v.html);
  await send({
    from: email.to, to: [email.from], subject: v.subject || replySubject(email.subject), text: writtenText(html), html,
    refs: [...email.refs, email.messageId], files: [], automatic: true,
  });
}

/**
 * One-click unsubscribing (RFC 8058). The address comes from a stranger's
 * email, so this can only reach the public internet, never this server's own
 * network, and it follows no redirects.
 */
export function clickUnsubscribe(target: string): Promise<boolean> {
  const url = new URL(target);
  if (DEMO) return Promise.resolve(true);
  if (url.protocol !== 'https:' || (url.port && url.port !== '443') || isIP(url.hostname.replace(/^\[|\]$/g, ''))) return Promise.resolve(false);
  return new Promise((resolve) => {
    const body = 'List-Unsubscribe=One-Click';
    const req = request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'Content-Length': body.length },
      signal: AbortSignal.timeout(10_000),
      // Checked at the moment of connecting, so the name can't change its answer in between.
      lookup: (host, options, done) => {
        lookup(host, { family: 4 }, (err, ip) => {
          if (!err && !isPublic(ip)) err = Object.assign(new Error('Not a public address'), { code: 'EBLOCKED' });
          if (options.all) (done as unknown as (e: Error | null, a: { address: string; family: number }[]) => void)(err, err ? [] : [{ address: ip, family: 4 }]);
          else done(err, ip, 4);
        });
      },
    }, (res) => {
      res.resume();
      resolve((res.statusCode ?? 500) < 400);
    });
    req.on('error', () => resolve(false));
    req.end(body);
  });
}
