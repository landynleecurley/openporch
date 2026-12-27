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

export const sayWhen = (at: number) =>
  new Date(at).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** For a date and time box, which wants local time without a zone. */
export function toBox(at: number): string {
  const d = new Date(at);
  return new Date(at - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
