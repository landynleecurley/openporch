import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ago, schedulePresets, snoozePresets, toBox } from '../lib/when.ts';

const names = (list: { name: string }[]) => list.map((p) => p.name).join(', ');
const day = (at: number) => new Date(at).toDateString().slice(0, 10);

test('snooze suggestions fit the day', () => {
  // December 2026: the 23rd is a Wednesday.
  const wednesday = snoozePresets(new Date(2026, 11, 23, 9));
  assert.equal(names(wednesday), 'Later today, Tomorrow, This weekend, Next week');
  assert.deepEqual(wednesday.map((p) => day(p.at)), ['Wed Dec 23', 'Thu Dec 24', 'Sat Dec 26', 'Mon Dec 28']);
  assert.equal(names(snoozePresets(new Date(2026, 11, 25, 20))), 'Tomorrow, Next week');
  assert.equal(day(snoozePresets(new Date(2026, 11, 27, 20)).at(-1)!.at), 'Mon Jan 04');
});

test('every suggestion is ahead, whatever the time', () => {
  for (let h = 0; h < 24 * 14; h++) {
    const now = new Date(2026, 11, 20, h, 59);
    for (const p of [...snoozePresets(now), ...schedulePresets(now)]) assert.ok(p.at > now.getTime(), `${p.name} at ${now}`);
  }
});

test('the date box gets local time', () => {
  assert.equal(toBox(new Date(2026, 11, 26, 9, 5).getTime()), '2026-12-26T09:05');
});

test('how long ago an email came', () => {
  const now = new Date(2026, 11, 27, 13, 0).getTime();
  const at = (...a: [number, number, number, number]) => ago(new Date(2026, ...a).getTime(), now);
  assert.equal(ago(now - 20_000, now), 'just now');
  assert.equal(ago(now + 30_000, now), 'just now');
  assert.equal(at(11, 27, 12, 59), '1 minute ago');
  assert.equal(at(11, 27, 0, 5), '12 hours ago');
  assert.equal(at(11, 26, 23, 50), 'yesterday');
  assert.equal(at(11, 26, 0, 1), 'yesterday');
  assert.equal(at(11, 25, 23, 50), '2 days ago');
  assert.equal(at(11, 14, 9, 0), '13 days ago');
  assert.equal(at(11, 13, 9, 0), '');
  assert.equal(ago(now + 3_600_000, now), '');
});
