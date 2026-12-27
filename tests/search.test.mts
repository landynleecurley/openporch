import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildSearch, namesPlace, parseSearch, searchSql, type Term } from '../lib/search.ts';

/** Short form, so the tests are easy to read. */
const show = (t: Term): string =>
  t.kind === 'match' ? `${t.key || 'text'}=${t.value}`
    : t.kind === 'not' ? `not(${show(t.term)})` : `${t.kind}(${t.terms.map(show).join(' ')})`;
const parsed = (s: string) => show(parseSearch(s));

test('words, phrases and operators', () => {
  assert.equal(parsed('hello'), 'text=hello');
  assert.equal(parsed('hello "big world" from:ann'), 'and(text=hello text=big world from=ann)');
  assert.equal(parsed('subject:"your invoice" FROM:Ann'), 'and(subject=your invoice from=Ann)');
  assert.equal(parsed('http://a.test 10:30'), 'and(text=http://a.test text=10:30)');
});

test('not, OR and groups', () => {
  assert.equal(parsed('-is:unread cat OR dog fish'), 'and(not(is=unread) or(text=cat text=dog) text=fish)');
  assert.equal(parsed('a OR b OR c'), 'or(text=a text=b text=c)');
  assert.equal(parsed('from:(ann OR bob)'), 'or(from=ann from=bob)');
  assert.equal(parsed('{a b} -(c d)'), 'and(or(text=a text=b) not(and(text=c text=d)))');
});

test('unfinished searches never throw', () => {
  for (const s of ['', ' ', '"', '(', ')', '-', '--', '- -', 'from:', 'from:(', 'from:"', 'OR', 'a OR', '{', '}))', '-(', 'OR OR OR', 'from:()']) {
    const values: unknown[] = [];
    assert.equal(typeof searchSql(parseSearch(s), (v) => `$${values.push(v)}`), 'string', s);
  }
});

test('typed text only ever travels as values', () => {
  const values: unknown[] = [];
  const nasty = `x'; DROP TABLE threads; --`;
  const sql = ['', 'from:', 'label:', 'has:', 'is:', 'in:', 'before:', 'older_than:', 'larger:', 'filename:', 'size:']
    .map((k) => searchSql(parseSearch(`${k}"${nasty}"`), (v) => `$${values.push(v)}`)).join('\n');
  assert.ok(!/drop table/i.test(sql));
  assert.ok(values.length >= 10);
});

test('knows when a search names a place', () => {
  assert.ok(namesPlace(parseSearch('cat in:spam')));
  assert.ok(namesPlace(parseSearch('is:trash')));
  assert.ok(!namesPlace(parseSearch('cat is:unread')));
  assert.ok(!namesPlace(parseSearch('-in:inbox')));
});

test('the options form writes a search', () => {
  assert.equal(
    buildSearch({ from: 'ann', subject: 'big news', without: 'cat dog', files: true, within: '1w', size: '5M', words: ' ' }),
    'from:ann subject:(big news) -{cat dog} has:attachment larger:5M newer_than:1w',
  );
  assert.equal(buildSearch({}), '');
});
