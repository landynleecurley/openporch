import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decodeText, parseTable, previewKind, shownType } from '../lib/files.ts';

test('what each file is shown as', () => {
  const cases: [string, string, string][] = [
    ['image/png', 'a.png', 'image'], ['image/jpg', 'a.jpg', 'image'],
    ['application/octet-stream', 'Scan.PDF', 'pdf'], ['video/mp4', 'a.mp4', 'video'],
    ['audio/mpeg', 'a.mp3', 'audio'], ['text/csv', 'a.csv', 'table'],
    ['application/vnd.ms-excel', 'a.csv', 'table'], ['text/plain; charset=utf-8', 'a', 'text'],
    ['text/html', 'a.html', 'text'], ['application/zip', 'a.zip', 'office'],
    ['application/octet-stream', 'a.DOCX', 'office'], ['application/vnd.ms-excel', 'a.xls', 'office'],
    ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'a', 'office'],
    ['application/x-7z-compressed', 'a.7z', 'none'],
  ];
  for (const [type, name, kind] of cases) assert.equal(previewKind(type, name), kind, name);
});

test('files that could run code are never served as themselves', () => {
  assert.equal(shownType('text/html', 'a.png'), null);
  assert.equal(shownType('application/xhtml+xml', 'a.pdf'), null);
  assert.equal(shownType('application/octet-stream', 'a.html'), null);
});

test('tables', () => {
  assert.deepEqual(parseTable('a,b\r\n"x, ""y""",2\n\n'), [['a', 'b'], ['x, "y"', '2']]);
  assert.deepEqual(parseTable('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.equal(parseTable('a\n'.repeat(50)).length, 8);
  assert.deepEqual(parseTable(''), []);
});

test('text from old and new programs', () => {
  assert.equal(decodeText(new TextEncoder().encode('Café 日本')), 'Café 日本');
  assert.equal(decodeText(new Uint8Array([0xff, 0xfe, 0x43, 0, 0xe9, 0])), 'Cé');
  assert.equal(decodeText(new Uint8Array([0xfe, 0xff, 0, 0x43, 0, 0xe9])), 'Cé');
  assert.equal(decodeText(new Uint8Array([0x43, 0xe9, 0x21])), 'Cé!');
  // Cut in the middle of a character.
  assert.equal(decodeText(new TextEncoder().encode('Café').slice(0, -1)), 'Caf');
});
