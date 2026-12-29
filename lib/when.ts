/* When things happen, in words. */

/** Suggested times for snoozing and scheduling, in the reader's own time zone. */
export type Preset = { name: string; at: number };

const on = (now: Date, days: number, hour: number) =>
  new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour).getTime();
/** Days until the next one, never today. */
const until = (now: Date, weekday: number) => ((weekday - now.getDay() + 6) % 7) + 1;

export function snoozePresets(now: Date): Preset[] {
  const [saturday, monday] = [until(now, 6), until(now, 1)];
  return [
    ...(now.getHours() < 17 ? [{ name: 'Later today', at: on(now, 0, 18) }] : []),
    { name: 'Tomorrow', at: on(now, 1, 8) },
    // Not when it's tomorrow, or already the weekend.
    ...(saturday > 1 && saturday < 6 ? [{ name: 'This weekend', at: on(now, saturday, 8) }] : []),
    { name: 'Next week', at: on(now, monday > 1 ? monday : monday + 7, 8) },
  ];
}

export function schedulePresets(now: Date): Preset[] {
  const monday = until(now, 1);
  return [
    { name: 'Tomorrow morning', at: on(now, 1, 8) },
    { name: 'Tomorrow afternoon', at: on(now, 1, 13) },
    ...(monday > 1 ? [{ name: 'Monday morning', at: on(now, monday, 8) }] : []),
  ];
}

/** What a date is written with: the time now, and where the reader is. */
export type Clock = { now: number; zone: string; locale: string };

/** The app speaks English, but dates look as they do where you live: "Sep 8, 3:43 PM" in the US, "8 Sept, 15:43" in Germany. */
export function localeFor(language: string | null | undefined): string {
  try {
    return `en-${new Intl.Locale(language!.split(/[,;]/)[0].trim()).maximize().region ?? 'US'}`;
  } catch {
    return 'en-US';
  }
}

/** Anyone can send any time zone, so only pass on one that exists. */
export function knownZone(zone: unknown): string {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: String(zone) }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}

/** The clock of whoever has this browser. */
export const myClock = (): Clock => ({ now: Date.now(), zone: Intl.DateTimeFormat().resolvedOptions().timeZone, locale: localeFor(navigator.language) });

const DATE = { month: 'short', day: 'numeric' } as const;
const DAY = 86_400_000;

// Browsers don't agree on which narrow space goes before "PM".
const write = (at: number, { zone, locale }: Clock, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { timeZone: zone, ...options }).format(at).replaceAll('\u202f', '\u00a0');

/** "3:43 PM", or "03:43" where the day has 24 hours. */
function clockTime(at: number, clock: Clock): string {
  const { hourCycle } = new Intl.DateTimeFormat(clock.locale, { hour: 'numeric' }).resolvedOptions();
  return write(at, clock, { hour: hourCycle === 'h23' ? '2-digit' : 'numeric', minute: '2-digit' });
}

/** Which day it is there, counted so that two can be compared. Some days have 23 or 25 hours. */
function dayOf(at: number, zone: string): { day: number; year: number } {
  const [month, date, year] = new Intl.DateTimeFormat('en-US', { timeZone: zone, year: 'numeric', month: 'numeric', day: 'numeric' }).format(at).split('/').map(Number);
  return { day: Date.UTC(year, month - 1, date) / DAY, year };
}

/** How many days ago it was, and whether the year needs saying. */
function since(at: number, clock: Clock) {
  const [then, today] = [dayOf(at, clock.zone), dayOf(clock.now, clock.zone)];
  return { days: today.day - then.day, year: then.year === today.year ? {} : { year: 'numeric' as const } };
}

/** For lists: "3:43 PM" today, "Sun 3:43 PM" this week, then "Dec 12" and "Dec 12, 2025". */
export function shortTime(at: number, clock: Clock): string {
  const { days, year } = since(at, clock);
  if (days === 0) return clockTime(at, clock);
  if (Math.abs(days) < 7) return `${write(at, clock, { weekday: 'short' })} ${clockTime(at, clock)}`;
  return write(at, clock, { ...DATE, ...year });
}

/** "Sun, Dec 27 at 3:43 PM" */
export const exactTime = (at: number, clock: Clock) =>
  `${write(at, clock, { weekday: 'short', ...DATE, ...since(at, clock).year })} at ${clockTime(at, clock)}`;

/** For sentences: "tomorrow at 8:00 AM", or the date when it's further away. */
export function longTime(at: number, clock: Clock): string {
  const near = ['yesterday', 'today', 'tomorrow'][1 - since(at, clock).days];
  return near ? `${near} at ${clockTime(at, clock)}` : exactTime(at, clock);
}

/** Everything about it, for when you point at a shorter one. */
export const fullTime = (at: number, clock: Clock) =>
  `${write(at, clock, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })} at ${clockTime(at, clock)}`;

/** The heading a list puts it under. */
export function sectionOf(at: number, clock: Clock): string {
  const { days, year } = since(at, clock);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days <= 7) return 'Last 7 days';
  if (days <= 30) return 'Last 30 days';
  return write(at, clock, { month: 'long', ...year });
}

const relative = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });

/** "5 minutes ago", "yesterday". Nothing once the date says more. */
export function ago(at: number, clock: Clock): string {
  const { days } = since(at, clock);
  if (days > 13 || at > clock.now + 60_000) return '';
  if (days > 0) return relative.format(-days, 'day');
  const minutes = Math.floor((clock.now - at) / 60_000);
  if (minutes < 1) return 'just now';
  return minutes < 60 ? relative.format(-minutes, 'minute') : relative.format(-Math.floor(minutes / 60), 'hour');
}

/** For a date and time box, which wants local time without a zone. */
export function toBox(at: number): string {
  const d = new Date(at);
  return new Date(at - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
