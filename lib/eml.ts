import type { MessageRow } from './types';

const word = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s).toString('base64')}?=`);
const wrap = (base64: string) => base64.replace(/.{76}/g, '$&\r\n');
const quote = (s: string) => `"${s.replace(/["\\\r\n]/g, '_')}"`;

/**
 * An email as a file other mail apps can open. The headers are the ones it
 * arrived with. The rest is put together again from what was saved.
 */
export function toEml(m: MessageRow, files: { name: string; type: string; contentId: string | null; data: string }[]): string {
  const original = m.headers
    ?.replace(/\r?\n/g, '\r\n')
    // These described the original wrapping. A header can continue on lines that start with a space.
    .replace(/^(content-[\w-]+|mime-version):.*(\r\n[ \t].*)*(\r\n|$)/gim, '')
    .trim();
  const head = original || [
    `From: ${m.fromName ? `${word(m.fromName)} <${m.fromAddr}>` : m.fromAddr}`, `To: ${m.toAddrs}`,
    ...(m.ccAddrs ? [`Cc: ${m.ccAddrs}`] : []), `Subject: ${word(m.subject)}`,
    `Date: ${new Date(m.at).toUTCString().replace('GMT', '+0000')}`, `Message-ID: ${m.messageId}`,
    ...(m.refs ? [`References: ${m.refs.split(' ').join('\r\n ')}`] : []),
  ].join('\r\n');
  const part = (type: string, data: string, more: string[] = []) =>
    [`Content-Type: ${type}`, 'Content-Transfer-Encoding: base64', ...more, '', wrap(data)].join('\r\n');
  const join = (kind: string, parts: string[]) => {
    const edge = `=_${kind}_${m.id}`;
    return `Content-Type: multipart/${kind}; boundary="${edge}"\r\n\r\n${parts.map((p) => `--${edge}\r\n${p}\r\n`).join('')}--${edge}--`;
  };
  const text = part('text/plain; charset=utf-8', Buffer.from(m.text).toString('base64'));
  let body = m.html ? join('alternative', [text, part('text/html; charset=utf-8', Buffer.from(m.html).toString('base64'))]) : text;
  if (files.length > 0) {
    body = join('mixed', [body, ...files.map((f) => part(`${f.type}; name=${quote(word(f.name))}`, f.data, [
      `Content-Disposition: ${f.contentId ? 'inline' : 'attachment'}; filename=${quote(word(f.name))}`,
      ...(f.contentId ? [`Content-ID: <${f.contentId}>`] : []),
    ]))]);
  }
  return `${head}\r\nMIME-Version: 1.0\r\n${body}\r\n`;
}

/** An email in an mbox file, which holds many of them one after another. Every mail program can take those in. */
export function toMbox(eml: string, from: string, at: number): string {
  const [, day, date, month, year, time] = /^(\w+), (\d+) (\w+) (\d+) ([\d:]+)/.exec(new Date(at).toUTCString())!;
  // A line starting with "From " begins the next email, so one inside an email is marked.
  const body = eml.replace(/\r\n/g, '\n').replace(/^(>*From )/gm, '>$1');
  return `From ${from.replace(/\s+/g, '') || 'unknown'} ${day} ${month} ${date} ${time} ${year}\n${body}\n`;
}
