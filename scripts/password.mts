import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { hashPassword, newTotpSecret } from '../lib/credentials.ts';

/* `npm run password` prints what signing in needs. With `-- --vercel` it goes to the linked Vercel project instead. */

const rl = createInterface({ input: process.stdin, output: process.stdout });
const password = await rl.question('Choose a password (at least 14 characters): ');
rl.close();
if (password.length < 14) {
  console.error('Too short.');
  process.exit(1);
}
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
  console.log(`\nAdd this to your authenticator app as a "setup key", time-based:\n\n  ${secret}\n\nThen deploy again, so the app sees the new password.`);
} else {
  console.log(`\n${Object.entries(values).map(([name, value]) => `${name}=${value}`).join('\n')}\n`);
  console.log('Add TOTP_SECRET to your authenticator app as a "setup key", time-based.');
  console.log('Keep SETTINGS_KEY the same later on: it unlocks the token saved in Settings.');
}
