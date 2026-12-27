import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanHtml, isPlain, quotedHtml, textToHtml, writtenText } from '../lib/html.ts';

const FILE = '/draft-files/00000000-0000-4000-8000-000000000001';

test('formatting is kept', () => {
  for (const ok of [
    '<div>Hi <b>Sam</b><br></div>',
    '<ul><li>One</li><li>Two</li></ul>',
    '<a href="https://a.test/?x=1&amp;y=2">Link</a>',
    '<span style="color: rgb(1, 2, 3); font-size: 18px">Big</span>',
    `<img src="${FILE}" alt="Logo">`,
    '<div class="signature">Sam</div>',
  ]) assert.equal(cleanHtml(ok), ok);
});

test('anything that could run is dropped', () => {
  const nasty = [
    '<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<svg onload=alert(1)><a href="javascript:x">y</a></svg>',
    '<a href="javascript:alert(1)">x</a>', '<a href="java&#115;cript:alert(1)">x</a>', '<a href=" jav\tascript:alert(1)">x</a>',
    '<a href="&#x6A;avascript&colon;alert(1)">x</a>', '<iframe srcdoc="<script>1</script>"></iframe>', '<div onclick="x()">y</div>',
    '<b style="background-color: url(https://a.test)">x</b>', '<div style="position:fixed;top:0">x</div>', '<math><mi xlink:href="data:x">',
    '<style>*{}</style>', '<img src="data:image/svg+xml,<svg onload=1>">', '<a href="data:text/html,x">y</a>', '<form action=x><input name=a>',
    '<<script>alert(1)//<</script>', '<scr<script>ipt>alert(1)</scr</script>ipt>', '<div title="><img src=x onerror=alert(1)>">x</div>',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>">', '<img src="https://a.test/x" onload=1 alt="&quot; onerror=1">',
    '<a href="https://a.test" href="javascript:1">x</a>', '<img """><script>alert(1)</script>">', '<!--><script>1</script>-->', '<x-a onclick=1>',
  ];
  // What's left has to be only tags and attributes from the list, each properly quoted.
  const allowed = /^(?:[^<>]|<\/?(?:p|div|span|h[1-3]|li|blockquote|[ou]l|br|hr|b|strong|i|em|u|s|strike|pre|code|font|a|img)(?: (?:style|class|href|src|alt|width|height|color|size)="[^"<>]*")*>)*$/;
  for (const html of nasty) {
    const out = cleanHtml(html);
    assert.match(out, allowed, `${html} became ${out}`);
    assert.doesNotMatch(out, /(href|src)="\s*(javascript|data|vbscript)|url\(|position/i, `${html} became ${out}`);
    assert.equal(cleanHtml(out), out, 'cleaning twice changes nothing');
  }
});

test('broken HTML is closed and long input stays quick', () => {
  assert.equal(cleanHtml('<b>one<i>two'), '<b>one<i>two</i></b>');
  assert.equal(cleanHtml('<b><i>x</b>y</i>'), '<b><i>x</i></b>y');
  assert.equal(cleanHtml('1 < 2 & 3 > 2'), '1 &lt; 2 &amp; 3 &gt; 2');
  assert.equal(cleanHtml('safe<a "'), 'safe');
  const start = Date.now();
  for (const s of ['<', '<a "', '<b>', '&', "<a href='", '<!--', '<script>']) cleanHtml(s.repeat(60_000));
  assert.ok(Date.now() - start < 3000);
});

test('the plain version reads well', () => {
  assert.equal(
    writtenText('<div>Hi Sam,</div><div><br></div><div>See <a href="https://a.test/x">the page</a>:</div><ul><li>One</li><li>Two</li></ul><div>Thanks &amp; bye</div>'),
    'Hi Sam,\n\nSee the page (https://a.test/x):\n- One\n- Two\n\nThanks & bye',
  );
  assert.equal(writtenText('<a href="https://a.test/">https://a.test</a> <a href="mailto:a@b.co">a@b.co</a>'), 'https://a.test a@b.co');
  assert.equal(writtenText(textToHtml('a <b>\n\nc')), 'a <b>\n\nc');
});

test('plain messages are recognized', () => {
  assert.ok(isPlain('<div>Hi</div><div><br></div>'));
  assert.ok(!isPlain('<div>Hi <b>you</b></div>'));
  assert.ok(!isPlain('<div style="text-align: center">Hi</div>'));
});

test('quoted email loses its page wrapper', () => {
  assert.equal(quotedHtml('<!DOCTYPE html><html><head><title>x</title><style>a{}</style></head><body class=x><p>Hi</p><script>1</script></body></html>'), '<style>a{}</style><p>Hi</p>');
});
