import 'server-only';
import { randomUUID } from 'node:crypto';
import { DEMO } from './config';
import { getSettings } from './settings';

export type Outgoing = {
  from: string;
  to: string[];
  subject: string;
  text: string;
  /** Message IDs of the conversation so far, oldest first. */
  refs: string[];
  files: { name: string; type: string; data: string }[];
};

type CloudflareReply = {
  success?: boolean;
  errors?: { code?: number; message?: string }[];
  result?: { message_id?: string; permanent_bounces?: string[]; suppressed_recipients?: string[] } | null;
};

function problem(status: number, code: number | undefined): string {
  if (code === 10101 || code === 10102 || code === 10103) {
    return "Cloudflare didn't accept the email token. Check it's current and allowed to send.";
  }
  if (code === 10105 || code === 10208) {
    return 'Your Cloudflare plan can only email addresses you have verified.';
  }
  if (code === 10203 || code === 10204 || code === 10206 || code === 10207) {
    return "Cloudflare isn't ready to send for this domain. Check Email Sending in its dashboard.";
  }
  if (code === 10205) return 'Cloudflare has blocked this address because earlier email to it failed.';
  if (status === 429) return "You've reached Cloudflare's sending limit for now. Try again later.";
  return "The email wasn't sent. Try again in a moment.";
}

/** Sends through Cloudflare. `warning` means it went, but not to everyone. */
export async function send(
  mail: Outgoing,
): Promise<{ ok: true; messageId: string; warning?: string } | { ok: false; error: string }> {
  if (DEMO) return { ok: true, messageId: `<${randomUUID()}@demo>` };
  const { name, accountId, token } = await getSettings();
  if (!accountId || !token) return { ok: false, error: "Sending isn't set up yet. Add your Cloudflare details in Settings." };

  let res: Response;
  let data: CloudflareReply | null;
  try {
    res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/email/sending/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: name ? { address: mail.from, name } : mail.from,
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        ...(mail.refs.length > 0 && {
          headers: {
            'In-Reply-To': mail.refs.at(-1),
            // Long conversations would outgrow the header limit.
            References: mail.refs.slice(-20).join(' '),
          },
        }),
        ...(mail.files.length > 0 && {
          attachments: mail.files.map((f) => ({
            content: f.data, filename: f.name, type: f.type, disposition: 'attachment',
          })),
        }),
      }),
      signal: AbortSignal.timeout(25_000),
      cache: 'no-store',
    });
    data = (await res.json().catch(() => null)) as CloudflareReply | null;
  } catch (err) {
    console.error('Email send failed', err);
    return {
      ok: false,
      error: "Cloudflare didn't answer, so this may or may not have been sent. Check its activity log before trying again.",
    };
  }
  if (!res.ok || !data?.success) {
    console.error('Email not sent', res.status, data?.errors?.[0]);
    return { ok: false, error: problem(res.status, data?.errors?.[0]?.code) };
  }
  const refused = [...(data.result?.permanent_bounces ?? []), ...(data.result?.suppressed_recipients ?? [])];
  if (refused.length >= mail.to.length) {
    return { ok: false, error: `${refused.join(', ')} doesn't accept email.` };
  }
  return {
    ok: true,
    messageId: data.result?.message_id ?? `<${randomUUID()}@unknown>`,
    ...(refused.length > 0 && { warning: `Sent, but not to ${refused.join(', ')}.` }),
  };
}
