import 'server-only';
import { DEMO } from './config';
import { clean, oneLine, parseRecipients } from './text';

/** Your name and addresses, from Settings or the setup guide. */
export function readYou(form: FormData): { name: string; addresses: string[] } | { error: string } {
  const { ok, bad } = parseRecipients(String(form.get('addresses') ?? '').toLowerCase());
  if (bad.length > 0) return { error: `"${bad[0]}" isn't an email address.` };
  if (ok.length === 0) return { error: 'Add at least one address.' };
  if (ok.length > 50) return { error: 'That is more than 50 addresses.' };
  return { name: oneLine(clean(String(form.get('name') ?? ''))).slice(0, 100), addresses: ok };
}

/** What sending needs. An empty token keeps the saved one. */
export function readCloudflare(form: FormData): { accountId: string; token: string } | { error: string } {
  const typed = String(form.get('accountId') ?? '').trim().toLowerCase();
  // It's also in the address of every page there, so that works too.
  const accountId = /^https:\/\/dash\.cloudflare\.com\/([0-9a-f]{32})\b/.exec(typed)?.[1] ?? typed;
  if (accountId && !/^[0-9a-f]{32}$/.test(accountId)) {
    return { error: 'A Cloudflare account ID is 32 letters and numbers. Copy it from your Cloudflare dashboard.' };
  }
  const token = DEMO ? '' : String(form.get('token') ?? '').trim();
  if (token && !process.env.SETTINGS_KEY) return { error: 'Set SETTINGS_KEY before saving a token here.' };
  if (/[^\x21-\x7e]/.test(token) || token.length > 400) return { error: "That doesn't look like a Cloudflare token." };
  return { accountId, token };
}
