import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkPassword, checkTotp, hashPassword, newTotpSecret, totp } from '../lib/credentials.ts';
import { deviceName, failedChecks, findLinks, htmlToText, initials, isAutomatic, pictureType, messageIds, parseMailto, parseRecipients, readSender, replySubject, shortAddress, splitQuoted, unsubscribeWay } from '../lib/text.ts';

test('addresses are shortened unless two domains share the name', () => {
  const all = ['hello@one.com', 'hello@two.com', 'sales@one.com'];
  assert.equal(shortAddress('sales@one.com', all), 'sales');
  assert.equal(shortAddress('hello@one.com', all), 'hello@one.com');
  assert.equal(shortAddress('old@one.com', all), 'old');
});

test('logos are recognized by their contents', () => {
  const text = (s: string) => new TextEncoder().encode(s);
  assert.equal(pictureType(Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0)), 'image/png');
  assert.equal(pictureType(Uint8Array.of(0xff, 0xd8, 0xff, 0xe0)), 'image/jpeg');
  assert.equal(pictureType(text('RIFF\u0001\u0002\u0003\u0004WEBPVP8 ')), 'image/webp');
  assert.equal(pictureType(text('<svg xmlns="http://www.w3.org/2000/svg"/>')), 'image/svg+xml');
  assert.equal(pictureType(text('\ufeff<?xml version="1.0"?>\n<!-- made by hand -->\n<svg viewBox="0 0 1 1"/>')), 'image/svg+xml');
  assert.equal(pictureType(text('<html><svg></svg></html>')), null);
  assert.equal(pictureType(text('GIF89a')), null);
  assert.equal(pictureType(new Uint8Array()), null);
});

test('password hashes match only their password', () => {
  const hash = hashPassword('a long test password');
  assert.ok(checkPassword('a long test password', hash));
  assert.ok(!checkPassword('another password', hash));
  assert.ok(!checkPassword('x', 'nonsense'));
});

test('codes follow RFC 6238', () => {
  // The RFC's own secret and answers, cut to six digits.
  const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(totp(secret, Math.floor(59 / 30)), '287082');
  assert.equal(totp(secret, Math.floor(1111111109 / 30)), '081804');
  assert.equal(totp(secret, Math.floor(20000000000 / 30)), '353130');
  assert.ok(checkTotp('287 082', secret, 59_000));
  assert.ok(!checkTotp('287082', secret, 59_000 + 90_000));
  assert.ok(!checkTotp('', secret));
  assert.match(newTotpSecret(), /^[A-Z2-7]{32}$/);
});

test('recipients', () => {
  assert.deepEqual(parseRecipients('a@b.co, c@d.co;a@b.co'), { ok: ['a@b.co', 'c@d.co'], bad: [] });
  assert.deepEqual(parseRecipients('nope a@b.co').bad, ['nope']);
});

test('quoted text is separated', () => {
  assert.deepEqual(splitQuoted('Yes\n\nOn Monday, Sam wrote:\n> Hi'), { fresh: 'Yes', quoted: 'On Monday, Sam wrote:\n> Hi' });
  assert.equal(splitQuoted('On time and on budget').quoted, '');
  assert.equal(splitQuoted('> only a quote').fresh, '> only a quote');
});

test('html becomes readable text', () => {
  assert.equal(htmlToText('<style>x{}</style><p>Hi&nbsp;Sam</p><p>A &amp; B</p>'), 'Hi Sam\nA & B');
});

test('headers', () => {
  assert.deepEqual(messageIds('<a@x> <b@y>'), ['<a@x>', '<b@y>']);
  assert.equal(replySubject('RE: Hi'), 'RE: Hi');
  assert.ok(failedChecks('mx.cloudflare.net; dkim=none; dmarc=fail header.from=x.co'));
  assert.ok(!failedChecks('mx.cloudflare.net; dmarc=pass'));
  assert.ok(!failedChecks('evil.example; dmarc=fail'));
});

test('unsubscribing', () => {
  const both = '<mailto:off@list.test?subject=stop>, <https://list.test/off>';
  assert.deepEqual(unsubscribeWay(both, true), { way: 'click', to: 'https://list.test/off' });
  assert.deepEqual(unsubscribeWay(both, false), { way: 'email', to: 'mailto:off@list.test?subject=stop' });
  assert.deepEqual(unsubscribeWay('<https://list.test/off>', false), { way: 'page', to: 'https://list.test/off' });
  assert.equal(unsubscribeWay('<http://list.test/off>', true), null);
  assert.equal(unsubscribeWay('<javascript:alert(1)>', true), null);
  assert.equal(unsubscribeWay(null, true), null);
});

test('email links', () => {
  assert.deepEqual(parseMailto('mailto:a+b@x.co?cc=c@x.co&Subject=Hi%20there&body=1+1'), { to: 'a+b@x.co', cc: 'c@x.co', bcc: '', subject: 'Hi there', body: '1+1' });
  assert.equal(parseMailto('mailto:a@x.co?subject=one%0D%0ABcc:%20evil@x.co')!.subject.includes('\n'), false);
  assert.equal(parseMailto('https://x.co'), null);
  assert.equal(parseMailto('nonsense'), null);
});

test('mail nobody should be answered for', () => {
  const auto = (h: Record<string, string>, from = 'ann@x.co') => isAutomatic((k) => h[k], from);
  assert.equal(auto({}), false);
  assert.equal(auto({ 'auto-submitted': 'no' }), false);
  assert.equal(auto({ 'auto-submitted': 'auto-replied' }), true);
  assert.equal(auto({ precedence: 'bulk' }), true);
  assert.equal(auto({ 'list-id': '<news.x.co>' }), true);
  assert.equal(auto({ 'return-path': '<>' }), true);
  for (const from of ['no-reply@x.co', 'noreply@x.co', 'mailer-daemon@x.co', 'bounce@x.co']) assert.equal(auto({}, from), true, from);
  assert.equal(auto({}, 'norepta@x.co'), false);
});

test('addresses in plain text become links', () => {
  const links = (s: string) => findLinks(s).filter((p) => p.href).map((p) => [p.text, p.href]);
  const same = (s: string) => assert.equal(findLinks(s).map((p) => p.text).join(''), s);
  assert.deepEqual(links('See https://a.test/x?b=1&c=2, or www.b.test/old).'), [['https://a.test/x?b=1&c=2', 'https://a.test/x?b=1&c=2'], ['www.b.test/old', 'https://www.b.test/old']]);
  assert.deepEqual(links('(https://a.test/wiki/Porch_(house)) and <ann+x@b.co.uk>.'), [['https://a.test/wiki/Porch_(house)', 'https://a.test/wiki/Porch_(house)'], ['ann+x@b.co.uk', 'mailto:ann+x@b.co.uk']]);
  assert.deepEqual(links('javascript:alert(1) data:text/html,x file:///etc 12:30 a.b 5@ @me'), []);
  assert.deepEqual(findLinks('nothing here'), [{ text: 'nothing here' }]);
  assert.deepEqual(findLinks(''), []);
  for (const s of ['See https://a.test/x?b=1&c=2, or www.b.test/old).', 'a@b.co', 'https://', 'https://[bad and more', 'x www.a.test. y']) same(s);
  const start = Date.now();
  for (const s of ['a'.repeat(300_000), 'www.'.repeat(80_000), `https://${')'.repeat(300_000)}`, 'a.'.repeat(150_000) + '@']) same(s);
  assert.ok(Date.now() - start < 1500, 'long text is quick');
});

test('people get letters for a picture', () => {
  assert.equal(initials('Priya Nair', 'p@x.test'), 'PN');
  assert.equal(initials('The Layout Letter', 'p@x.test'), 'TL');
  assert.equal(initials('"Élodie"', 'p@x.test'), 'É');
  assert.equal(initials('no-reply@shop.test', 'no-reply@shop.test'), 'NT');
  assert.equal(initials('***', 'zed@x.test'), 'Z');
  assert.equal(initials('', ''), '?');
});

test('devices are named after what the browser says', () => {
  const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko)';
  assert.equal(deviceName(`${mac} Chrome/140.0.0.0 Safari/537.36`), 'Chrome on Mac');
  assert.equal(deviceName(`${mac} Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0`), 'Edge on Mac');
  assert.equal(deviceName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'), 'Safari on iPhone');
  assert.equal(deviceName('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'), 'Chrome on Android');
  assert.equal(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0'), 'Firefox on Windows');
  assert.equal(deviceName(''), 'A browser');
});

test('a sender to block is an address or a whole domain', () => {
  assert.equal(readSender(' Pest@Bad.test '), 'pest@bad.test');
  for (const typed of ['bad.test', '@bad.test', '*@bad.test', 'https://bad.test/page']) assert.equal(readSender(typed), '@bad.test');
  for (const typed of ['', 'pest', 'pest@', 'two words.test', '/bad.test']) assert.equal(readSender(typed), null);
});
