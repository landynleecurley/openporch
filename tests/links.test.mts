import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { type Place, fromCode, mailPath, pageBefore, placeLink, readPlace, toCode } from '../lib/links.ts';

const read = (link: string) => readPlace(link.split('/').slice(2));

test('codes turn back into ids', () => {
  for (const id of ['00000000-0000-0000-0000-000000000000', 'ffffffff-ffff-ffff-ffff-ffffffffffff', ...Array.from({ length: 200 }, () => randomUUID())]) {
    assert.match(toCode(id), /^[b-df-hj-np-tv-xzB-DF-HJ-NP-TV-XZ]{25}$/);
    assert.equal(fromCode(toCode(id)), id);
  }
});

test('anything else is no code', () => {
  for (const code of ['', 'b', 'Z'.repeat(25), 'a'.repeat(25), 'b'.repeat(26), randomUUID()]) assert.equal(fromCode(code), null, code);
});

test('links look like this', () => {
  assert.equal(placeLink({ folder: 'inbox' }), '/mail/inbox');
  assert.equal(placeLink({ user: 0, folder: 'sent' }), '/mail/u/0/sent');
  assert.equal(placeLink({ user: 2, folder: 'label', name: 'This week' }), '/mail/u/2/label/This+week');
  assert.equal(placeLink({ folder: 'search', name: 'from:ann@b.co a+b' }), '/mail/search/from%3Aann%40b.co+a%252Bb');
});

test('links are read back', () => {
  const thread = randomUUID();
  const places: Place[] = [
    { folder: 'inbox' }, { user: 0, folder: 'inbox', thread }, { folder: 'label', name: 'Größe / 100% + "x"', thread },
    { user: 12, folder: 'search', name: 'subject:"50% off" (a OR b) c/d?e#f' },
  ];
  for (const place of places) {
    const link = placeLink(place);
    assert.deepEqual(read(link), place);
    // Next.js decodes each part and encodes it again before a page sees it.
    assert.deepEqual(readPlace(link.split('/').slice(2).map((p) => encodeURIComponent(decodeURIComponent(p)))), place);
  }
  assert.deepEqual(read('/mail/u/1'), { user: 1, folder: 'inbox' });
});

test('wrong links', () => {
  for (const link of ['/mail/nope', '/mail/label', '/mail/search/+', '/mail/u', '/mail/u/x/inbox', '/mail/u/-1/inbox', '/mail/inbox/nope', '/mail/search/%E0%A4%A', `/mail/inbox/${toCode(randomUUID())}/more`]) {
    assert.equal(read(link), null, link);
  }
});

test('signing in only leads to a mail screen', () => {
  for (const good of ['/mail/inbox', '/mail/label/A%26B', '/mail/search/from%3Aann+invoice?p=2', '/mail/compose?to=ann@example.com']) assert.equal(mailPath(good), good);
  for (const bad of [undefined, null, '', '/', '/mail', '/setup', '/mailbox', 'https://evil.test/mail', '//evil.test/mail', '/\\evil.test/mail', '/mail/../..//evil.test', '/mail/..//evil.test', 'javascript:alert(1)', 'http://['])
    assert.equal(mailPath(bad), '/mail/inbox', String(bad));
});

test('the page asked for comes back exactly', () => {
  assert.equal(pageBefore(''), '/mail/inbox');
  assert.equal(pageBefore('?next=/mail/search/after%3A2026%2F12%2F01+50%2525'), '/mail/search/after%3A2026%2F12%2F01+50%2525');
  assert.equal(pageBefore('?p=2&tab=lists&next=/mail/inbox'), '/mail/inbox?p=2&tab=lists');
  assert.equal(pageBefore('?to=ann%40example.com&subject=a%26b&next=/mail/compose'), '/mail/compose?to=ann%40example.com&subject=a%26b');
  assert.equal(pageBefore('?next=//evil.test/mail'), '/mail/inbox');
});
