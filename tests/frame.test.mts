import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dropTrackers, frame, hasColors, hasRemote } from '../components/frame.ts';

const loads = (html: string) => !dropTrackers(html).includes('data-src');

test('pictures too small to see are left out, others are not', () => {
  assert.ok(!loads('<img src="https://a.test/o.gif" width="1" height="1">'));
  assert.ok(!loads("<IMG HEIGHT=0 WIDTH=0 SRC='https://a.test/o.gif'/>"));
  assert.ok(!loads('<img style="width:1px; height: 1px" src="https://a.test/o.gif">'));
  assert.ok(loads('<img src="https://a.test/line.gif" width="600" height="1">'));
  assert.ok(loads('<img src="https://a.test/a.png" width="100%" height="1">'));
  assert.ok(loads('<img src="https://a.test/a.png" width="1%" height="1%">'));
  assert.ok(loads('<img src="https://a.test/a.png" width="120" height="100" style="max-width:1px;max-height:1px">'));
  assert.ok(loads('<img src="https://a.test/?width=1&height=100">'));
  assert.ok(loads('<img src="https://a.test/a.png">'));
  const start = Date.now();
  dropTrackers('<img '.repeat(200_000));
  assert.ok(Date.now() - start < 1000, 'unfinished pictures are quick');
});

test('says whether an email has pictures to load', () => {
  assert.ok(hasRemote('<img src="https://a.test/a.png">'));
  assert.ok(hasRemote('<td background=http://a.test/a.png>'));
  assert.ok(hasRemote('<img src="//a.test/a.png">'));
  assert.ok(hasRemote('<p style="background:url(\'https://a.test/a.png\')">'));
  assert.ok(!hasRemote('<img src="cid:logo"><a href="https://a.test">x</a>'));
  assert.ok(!hasRemote(dropTrackers('<img src="https://a.test/o.gif" width="1" height="1">')));
});

test('pictures only load when they may, and always over a secure connection', () => {
  const html = '<img src="http://a.test/a.png"><p style="background:url(http://a.test/b.png)"><a href="http://a.test/">http://a.test/</a></p>';
  assert.match(frame(html, [], false), /img-src 'self' data:;/);
  const shown = frame(html, [], true);
  assert.match(shown, /img-src 'self' data: https:;/);
  assert.ok(shown.includes('src="https://a.test/a.png"') && shown.includes('url(https://a.test/b.png)'));
  assert.ok(shown.includes('<a href="http://a.test/">http://a.test/</a>'), 'links stay as they were');
});

test('pictures sent along come from the saved files', () => {
  const file = { id: 'f1', messageId: 'm', name: 'logo.png', type: 'image/png', size: 1, contentId: 'logo@x', saved: true };
  assert.ok(frame('<img src="cid:logo%40x">', [file], false).includes('src="/attachments/f1"'));
  assert.ok(frame('<img src="cid:other">', [file], false).includes('src="cid:other"'));
});

test('an email with colors of its own stays on white', () => {
  for (const s of ['<td bgcolor="#fff">', '<p style="color: red">', '<font color=red>', '<style>p{}</style>', '<p style="background:#eee">']) assert.ok(hasColors(s), s);
  for (const s of ['<p>Hi</p>', '<blockquote style="border-left-color:red">', '<p style="font-size:13px">the color red</p>']) assert.ok(!hasColors(s), s);
});
