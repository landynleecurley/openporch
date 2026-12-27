import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import worker from '../workers/inbound.js';

const env = { INBOUND_URL: 'https://app.test/api/inbound', INBOUND_EMAIL_SECRET: 's', BACKUP_TO: 'b@x.co' };
const realFetch = globalThis.fetch;
const realError = console.error;
afterEach(() => { globalThis.fetch = realFetch; console.error = realError; });

function message(size: number, forward = async () => {}) {
  const copies: string[] = [];
  return {
    copies,
    to: 'sales@x.co',
    rawSize: size,
    raw: new Blob([new Uint8Array(size)]).stream(),
    forward: async (to: string) => { copies.push(to); await forward(); },
  };
}
function app(status: number) {
  const seen: { size: number; headers: Record<string, string> }[] = [];
  globalThis.fetch = (async (_: string, init: { body: ArrayBuffer; headers: Record<string, string> }) => {
    seen.push({ size: init.body.byteLength, headers: init.headers });
    return new Response(null, { status });
  }) as unknown as typeof fetch;
  return seen;
}

test('saves to the app and sends a copy', async () => {
  const seen = app(200);
  const m = message(1000);
  await worker.email(m, env);
  assert.equal(seen[0].size, 1000);
  assert.equal(seen[0].headers['X-Truncated'], '0');
  assert.deepEqual(m.copies, ['b@x.co']);
});

test('cuts huge email short and says so', async () => {
  const seen = app(200);
  await worker.email(message(6_000_000), env);
  assert.equal(seen[0].size, 4_000_000);
  assert.equal(seen[0].headers['X-Truncated'], '1');
});

test('app down: the copy still goes, and the sender retries', async () => {
  app(500);
  const m = message(10);
  await assert.rejects(worker.email(m, env));
  assert.deepEqual(m.copies, ['b@x.co']);
});

test('a failed copy does not lose the email', async () => {
  app(200);
  console.error = () => {};
  await worker.email(message(10, async () => { throw new Error('no'); }), env);
});

test('the timer tells the app what time it is', async () => {
  const seen: [string, RequestInit][] = [];
  globalThis.fetch = (async (url: URL, init: RequestInit) => {
    seen.push([String(url), init]);
    return new Response(null, { status: seen.length === 1 ? 200 : 500 });
  }) as unknown as typeof fetch;
  await worker.scheduled({}, env);
  assert.equal(seen[0][0], 'https://app.test/api/tick');
  assert.deepEqual(seen[0][1].headers, { Authorization: 'Bearer s' });
  await assert.rejects(() => worker.scheduled({}, env));
});
