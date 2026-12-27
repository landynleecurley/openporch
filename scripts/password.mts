import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import encodeQR from 'qr';
import { APP_NAME } from '../lib/brand.ts';
import { hashPassword, newTotpSecret } from '../lib/credentials.ts';

/* `npm run password` prints what signing in needs. With `-- --vercel` it goes to the linked Vercel project instead. */

/** A QR code for an authenticator app, drawn here so the key goes nowhere else. Two squares share one character. */
function showCode(secret: string) {
  const link = `otpauth://totp/${APP_NAME}?secret=${secret}&issuer=${APP_NAME}`;
  const rows = encodeQR(link, 'raw', { ecc: 'low', border: 3 });
  // Black on white in any theme.
  const [black, white] = [16, 231];
  const lines = rows.filter((_, y) => y % 2 === 0).map((top, i) => top.map((dark, x) => {
    const below = rows[i * 2 + 1]?.[x] ?? false;
    return `\x1b[38;5;${dark ? black : white};48;5;${below ? black : white}m${dark === below ? ' ' : '▀'}`;
  }).join('') + '\x1b[0m');
  console.log(`\nScan this with your authenticator app:\n\n${lines.join('\n')}\n\nCan't scan it? Add this as a "setup key" instead, time-based:\n${secret}\n`);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
let password = await rl.question('Choose a password (at least 8 characters): ');
while (password.length < 8) password = await rl.question('Too short. Try one with at least 8 characters: ');
rl.close();
const secret = newTotpSecret();
const values = { APP_PASSWORD_HASH: hashPassword(password), TOTP_SECRET: secret, SETTINGS_KEY: randomBytes(32).toString('base64url') };

if (process.argv.includes('--vercel')) {
  for (const [name, value] of Object.entries(values)) {
    // A new SETTINGS_KEY would lock the token already saved in Settings, so an old one stays.
    const replace = name === 'SETTINGS_KEY' ? [] : ['--force'];
    const { status } = spawnSync('npx', ['--yes', 'vercel@latest', 'env', 'add', name, 'production', '--sensitive', ...replace], { input: value, stdio: ['pipe', 'ignore', 'pipe'] });
    if (status === 0) console.log(`Saved ${name}.`);
    else if (name === 'SETTINGS_KEY') console.log('Kept the SETTINGS_KEY that was there.');
    else {
      console.error(`Vercel didn't take ${name}. Run "npx vercel link" here first, then try again.`);
      process.exit(1);
    }
  }
  showCode(secret);
  console.log('Then deploy again, so the app sees the new password.');
} else {
  console.log(`\n${Object.entries(values).map(([name, value]) => `${name}=${value}`).join('\n')}\n`);
  showCode(secret);
  console.log('Keep SETTINGS_KEY the same later on: it unlocks the token saved in Settings.');
}
