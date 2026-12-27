import assert from 'node:assert/strict';
import { test } from 'node:test';
import { seal, unseal } from '../lib/credentials.ts';
import { readMx } from '../lib/domain.ts';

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
