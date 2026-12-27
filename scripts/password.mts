import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { hashPassword, newTotpSecret } from '../lib/credentials.ts';

const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question('Choose a password (at least 14 characters): ');
rl.close();
if (password.length < 14) {
  console.error('Too short.');
  process.exit(1);
}
const secret = newTotpSecret();
console.log(`\nAPP_PASSWORD_HASH=${hashPassword(password)}\nTOTP_SECRET=${secret}\nSETTINGS_KEY=${randomBytes(32).toString('base64url')}\n`);
console.log('Add TOTP_SECRET to your authenticator app as a "setup key", time-based.');
console.log('Keep SETTINGS_KEY the same later on: it unlocks the token saved in Settings.');
