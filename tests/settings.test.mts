import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MIN_KEY, checkTotp, newSettingsKey, newTotpSecret, seal, totp, totpLink, unseal } from '../lib/credentials.ts';
import { addToSpf, readMx } from '../lib/domain.ts';

test('a saved token can be read back only with the same key', () => {
  const sealed = seal('made-up-token', 'key one');
  assert.ok(!Buffer.from(sealed, 'base64').toString('latin1').includes('made-up-token'));
  assert.equal(unseal(sealed, 'key one'), 'made-up-token');
  assert.equal(unseal(sealed, 'key two'), null);
  assert.equal(unseal(sealed, ''), null);
  assert.notEqual(seal('made-up-token', 'key one'), sealed);
});

test('a changed or broken saved token is refused, not misread', () => {
  const bytes = Buffer.from(seal('made-up-token', 'key'), 'base64');
  bytes[bytes.length - 1] ^= 1;
  assert.equal(unseal(bytes.toString('base64'), 'key'), null);
  assert.equal(unseal('', 'key'), null);
  assert.equal(unseal('short', 'key'), null);
  assert.throws(() => seal('made-up-token', ''));
});

test('says where a domain sends its mail', () => {
  const mx = (...hosts: string[]) => hosts.map((exchange, i) => ({ exchange, priority: 10 * (i + 1) }));
  assert.deepEqual(readMx(mx('route1.mx.cloudflare.net', 'Route2.mx.cloudflare.net.')), { to: 'cloudflare' });
  assert.deepEqual(readMx(mx('mx.zoho.com', 'mx2.zoho.com')), { to: 'elsewhere', host: 'mx.zoho.com' });
  // Half moved over: some mail would still go to the old provider.
  assert.deepEqual(readMx(mx('route1.mx.cloudflare.net', 'mx.zoho.com')), { to: 'elsewhere', host: 'mx.zoho.com' });
  assert.deepEqual(readMx([{ exchange: '', priority: 0 }]), { to: 'nobody' });
  assert.deepEqual(readMx([]), { to: 'nobody' });
  assert.deepEqual(readMx(mx('evilmx.cloudflare.net')), { to: 'elsewhere', host: 'evilmx.cloudflare.net' });
});

test('Cloudflare is added to an SPF record without losing who was in it', () => {
  assert.deepEqual(addToSpf([['some-other=text'], ['v=spf1 include:zoho.com ~all']]), {
    now: 'v=spf1 include:zoho.com ~all', next: 'v=spf1 include:_spf.mx.cloudflare.net include:zoho.com ~all',
  });
  // Long records arrive in pieces.
  assert.equal(addToSpf([['v=spf1 include:a.exam', 'ple.com -all']])?.next, 'v=spf1 include:_spf.mx.cloudflare.net include:a.example.com -all');
  assert.equal(addToSpf([['v=spf1 include:_spf.mx.cloudflare.net ~all']]), null);
  assert.equal(addToSpf([['v=spf10 nonsense']]), null);
  assert.equal(addToSpf([]), null);
});

test('a scanned code signs you in', () => {
  const secret = newTotpSecret();
  assert.match(secret, /^[A-Z2-7]{32}$/);
  assert.equal(new URL(totpLink(secret, 'OpenPorch')).searchParams.get('secret'), secret);
  assert.ok(checkTotp(totp(secret, Math.floor(Date.now() / 30_000)), secret));
  assert.ok(newSettingsKey().length >= MIN_KEY);
});
