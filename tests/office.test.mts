import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import * as XLSX from 'xlsx';
import { readOffice } from '../lib/office.ts';

const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`fixtures/${name}`, import.meta.url)));
const utf16 = (s: string) => new Uint8Array(Buffer.from(s, 'utf16le'));

const officeToHtml = async (bytes: Uint8Array) => {
  const office = await readOffice(bytes);
  assert.ok('html' in office);
  return office.html;
};
const readSheets = async (bytes: Uint8Array) => {
  const office = await readOffice(bytes);
  assert.ok('sheets' in office);
  return office.sheets;
};

/** An Office 97 container holding these streams. */
function container(streams: Record<string, Uint8Array>): Uint8Array {
  const file = XLSX.CFB.utils.cfb_new();
  for (const [name, data] of Object.entries(streams)) XLSX.CFB.utils.cfb_add(file, `/${name}`, data);
  return new Uint8Array(XLSX.CFB.write(file, { type: 'buffer' }) as Buffer);
}

// Written by macOS, so these are real files rather than our idea of them.
for (const type of ['doc', 'docx', 'odt', 'rtf']) {
  test(`${type}: the text comes through, accents and all`, async () => {
    const html = await officeToHtml(fixture(`license.${type}`));
    for (const part of ['Photo license', 'Elena Ortiz', 'Café “quotes” &amp; 日本', 'Credit the photographer', '$240', 'the terms']) {
      assert.ok(html.includes(part), `${part} is missing from ${html}`);
    }
    assert.ok(!html.includes('HYPERLINK'), html);
  });
}

for (const type of ['xlsx', 'biff8', 'biff5', 'ods', 'xlsb'] as const) {
  test(`${type}: every sheet comes through`, async () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Item', 'Price'], ['<b>Notebook</b>', 18.5]]), 'Prices');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Second']]), 'More');
    const bytes = new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: type }));
    const sheets = await readSheets(bytes);
    assert.deepEqual(sheets.map((s) => [s.name, s.rows, s.cut]), [
      ['Prices', [['Item', 'Price'], ['<b>Notebook</b>', '18.5']], false], ['More', [['Second']], false],
    ]);
  });
}

test('sheets keep their row numbers, merged cells and widths, and say when they are cut', async () => {
  const book = XLSX.utils.book_new();
  const sheet = XLSX.utils.sheet_add_aoa(XLSX.utils.aoa_to_sheet([]), [['Title'], [], ['a', 'b']], { origin: 'B2' });
  sheet['!merges'] = [XLSX.utils.decode_range('B2:C2')];
  XLSX.utils.book_append_sheet(book, sheet, 'A');
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(Array.from({ length: 20_010 }, (_, i) => [`r${i}`])), 'Long');
  const [small, long] = await readSheets(new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' })));
  assert.deepEqual(small.rows, [['', '', ''], ['', 'Title', ''], [], ['', 'a', 'b']]);
  assert.deepEqual(small.merges, [{ row: 1, col: 1, rows: 1, cols: 2 }]);
  assert.equal(small.widths.length, 3);
  assert.ok(long.cut && long.rows.length === 20_000 && !small.cut);
});

test('pptx: slides in the order shown, with titles, tables and pictures', async () => {
  const slide = (inner: string) => strToU8(`<p:sld><p:cSld><p:spTree>${inner}</p:spTree></p:cSld></p:sld>`);
  const html = await officeToHtml(zipSync({
    'ppt/presentation.xml': strToU8('<p:sldIdLst><p:sldId id="256" r:id="rId2"/><p:sldId id="257" r:id="rId1"/></p:sldIdLst>'),
    'ppt/_rels/presentation.xml.rels': strToU8('<Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/>'),
    'ppt/slides/slide1.xml': slide('<a:tbl><a:tr h="1"><a:tc><a:p><a:r><a:t>Cell</a:t></a:r></a:p></a:tc></a:tr></a:tbl><p:pic><a:blip r:embed="rId9"/></p:pic>'),
    'ppt/slides/_rels/slide1.xml.rels': strToU8('<Relationship Id="rId9" Target="../media/image1.png"/>'),
    'ppt/slides/slide2.xml': slide('<p:sp><p:nvPr><p:ph type="title"/></p:nvPr><p:txBody><a:p><a:r><a:t>Hi &amp; wel</a:t></a:r><a:r><a:t>come</a:t></a:r></a:p></p:txBody></p:sp>'),
    'ppt/media/image1.png': new Uint8Array([1, 2, 3]),
  }));
  assert.ok(html.indexOf('<h2>Hi &amp; welcome</h2>') < html.indexOf('<td>Cell</td>'), html);
  assert.ok(html.includes('src="data:image/png;base64,AQID"'), html);
});

test('ppt: text from the outline and from text boxes', async () => {
  const record = (type: number, body: Uint8Array, head = 0) => {
    const out = new Uint8Array(8 + body.length);
    const v = new DataView(out.buffer);
    v.setUint16(0, head, true);
    v.setUint16(2, type, true);
    v.setUint32(4, body.length, true);
    out.set(body, 8);
    return out;
  };
  const join = (...parts: Uint8Array[]) => new Uint8Array(Buffer.concat(parts));
  const persist = record(1011, new Uint8Array(20));
  const html = await officeToHtml(container({
    'PowerPoint Document': join(
      record(1016, record(4008, strToU8('Click to edit')), 15),
      record(1000, record(4080, join(persist, record(4000, utf16('Títle\rTwo')), persist, record(4008, strToU8('Next'))), 15), 15),
      record(1006, record(1036, record(4008, strToU8('Box')), 15), 15),
    ),
  }));
  assert.ok(html.includes('<small>Slide 1</small><p>Títle</p><p>Two</p><p>Box</p>'), html);
  assert.ok(html.includes('<small>Slide 2</small><p>Next</p>') && !html.includes('Click to edit'), html);
});

test('Outlook messages', async () => {
  const html = await officeToHtml(container({
    '__substg1.0_0037001F': utf16('Lunch?'), '__substg1.0_0C1A001F': utf16('Ann'), '__substg1.0_1000001F': utf16('At noon\r\nAnn'),
  }));
  assert.ok(html.includes('<h2>Lunch?</h2>') && html.includes('<p>At noon</p>'), html);
});

test('zip: lists what is inside', async () => {
  const html = await officeToHtml(zipSync({ 'a/<x>.txt': strToU8('hello'), '__MACOSX/b': strToU8('') }));
  assert.ok(html.includes('a/&lt;x&gt;.txt') && html.includes('5 B') && !html.includes('MACOSX'), html);
});

test('locked, damaged and hostile files say why, and never hang', async () => {
  await assert.rejects(officeToHtml(container({ EncryptedPackage: new Uint8Array(100) })), /needs a password/);
  await assert.rejects(officeToHtml(strToU8('not an office file')), /can't be previewed/);
  await assert.rejects(officeToHtml(new Uint8Array()));
  const bomb = zipSync({ 'word/document.xml': new Uint8Array(160_000_000) }, { level: 1 });
  await assert.rejects(officeToHtml(bomb), /too big/);
  for (const type of ['doc', 'docx', 'odt', 'rtf']) {
    const file = fixture(`license.${type}`);
    await officeToHtml(file.slice(0, file.length / 2)).catch(() => {});
    for (let i = 30; i < file.length; i += 97) file[i] ^= 0x5a;
    await officeToHtml(file).catch(() => {});
  }
});
