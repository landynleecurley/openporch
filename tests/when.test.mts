import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Clock, ago, exactTime, knownZone, localeFor, longTime, schedulePresets, sectionOf, shortTime, snoozePresets, toBox } from '../lib/when.ts';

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

const zone = 'America/New_York';
/** Winter time in New York is five hours behind. */
const at = (month: number, day: number, hour: number, minute = 0, year = 2026) => Date.UTC(year, month - 1, day, hour + 5, minute);
const clock: Clock = { now: at(12, 28, 13), zone, locale: 'en-US' };
const plain = (s: string) => s.replaceAll('\u00a0', ' ');

test('how long ago an email came', () => {
  assert.equal(ago(clock.now - 20_000, clock), 'just now');
  assert.equal(ago(clock.now + 30_000, clock), 'just now');
  assert.equal(ago(at(12, 28, 12, 59), clock), '1 minute ago');
  assert.equal(ago(at(12, 28, 0, 5), clock), '12 hours ago');
  assert.equal(ago(at(12, 27, 23, 50), clock), 'yesterday');
  assert.equal(ago(at(12, 27, 0, 1), clock), 'yesterday');
  assert.equal(ago(at(12, 26, 23, 50), clock), '2 days ago');
  assert.equal(ago(at(12, 15, 9), clock), '13 days ago');
  assert.equal(ago(at(12, 14, 9), clock), '');
  assert.equal(ago(clock.now + 3_600_000, clock), '');
});

test('a list says as much as it needs to', () => {
  const short = (t: number, c = clock) => plain(shortTime(t, c));
  assert.equal(short(at(12, 28, 9, 5)), '9:05 AM');
  assert.equal(short(at(12, 28, 0, 0)), '12:00 AM');
  assert.equal(short(at(12, 27, 23, 59)), 'Sun 11:59 PM');
  assert.equal(short(at(12, 22, 15, 43)), 'Tue 3:43 PM');
  // The same weekday as today would look like today.
  assert.equal(short(at(12, 21, 15, 43)), 'Dec 21');
  assert.equal(short(at(12, 28, 9, 0, 2025)), 'Dec 28, 2025');
  // In another time zone it's another day.
  assert.equal(short(at(12, 28, 9, 5), { ...clock, zone: 'Asia/Tokyo' }), 'Mon 11:05 PM');
});

test('sentences use words for the days around today', () => {
  const long = (t: number) => plain(longTime(t, clock));
  assert.equal(long(at(12, 28, 9, 5)), 'today at 9:05 AM');
  assert.equal(long(at(12, 27, 9, 5)), 'yesterday at 9:05 AM');
  assert.equal(long(at(12, 29, 8)), 'tomorrow at 8:00 AM');
  assert.equal(long(at(12, 31, 8)), 'Thu, Dec 31 at 8:00 AM');
  assert.equal(long(at(1, 4, 8, 0, 2027)), 'Mon, Jan 4, 2027 at 8:00 AM');
});

test('lists are split by day, and midnight moves everything along', () => {
  assert.deepEqual([at(12, 28, 0), at(12, 27, 23), at(12, 26, 9), at(12, 21, 9), at(12, 20, 9), at(11, 28, 9), at(11, 27, 9), at(3, 1, 9, 0, 2025)].map((t) => sectionOf(t, clock)),
    ['Today', 'Yesterday', 'Last 7 days', 'Last 7 days', 'Last 30 days', 'Last 30 days', 'November', 'March 2025']);
  const late = at(12, 28, 23, 59);
  assert.equal(sectionOf(late, { ...clock, now: late }), 'Today');
  assert.equal(sectionOf(late, { ...clock, now: late + 60_000 }), 'Yesterday');
  // A sender's or server's clock can be a little ahead.
  assert.equal(sectionOf(at(12, 29, 0, 5), clock), 'Today');
});

test('the day the clocks change still counts as one', () => {
  // November 1st, 2026 has 25 hours in New York.
  const now = Date.UTC(2026, 10, 2, 5, 30);
  assert.equal(sectionOf(Date.UTC(2026, 10, 1, 4, 30), { ...clock, now }), 'Yesterday');
});

test('dates look as they do where the reader lives', () => {
  assert.equal(localeFor('de-DE,de;q=0.9,en;q=0.8'), 'en-DE');
  assert.equal(localeFor('en'), 'en-US');
  for (const odd of [null, undefined, '', '*', 'x'.repeat(50)]) assert.equal(localeFor(odd), 'en-US');
  assert.equal(shortTime(at(12, 28, 15, 43), { ...clock, now: at(12, 28, 16), locale: 'en-DE' }), '15:43');
  for (const locale of ['en-DE', 'en-GB', 'en-FR', 'en-SE']) assert.equal(shortTime(at(12, 28, 9, 5), { ...clock, locale }), '09:05');
  assert.equal(exactTime(at(12, 28, 15, 43), { ...clock, locale: 'en-GB' }).replace('Mon,', 'Mon'), 'Mon 28 Dec at 15:43');
});

test('only time zones that exist get through', () => {
  assert.equal(knownZone('Europe/Amsterdam'), 'Europe/Amsterdam');
  for (const odd of [undefined, null, '', "UTC'; DROP TABLE threads", 'Mars/Olympus']) assert.equal(knownZone(odd), 'UTC');
});
