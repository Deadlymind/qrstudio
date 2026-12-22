/** Days and times: whether there are such, and what the clocks of another place show then. */

const two = (value: number) => String(value).padStart(2, "0");

/** A day and a time of day, as the clocks of some place show them. */
export type Clock = { year: number; month: number; day: number; hour: number; minute: number; second: number };

/** Nobody has a 30 February, and 14:60 is no time. */
export function exists({ year, month, day, hour, minute, second }: Clock): boolean {
  const time = new Date(Date.UTC(year, month - 1, day));
  // A year typed as "27" arrives as 0027.
  return year >= 1000 && year <= 9999 && time.getUTCMonth() === month - 1 && time.getUTCDate() === day && hour < 24 && minute < 60 && second < 60;
}

/** "2027-05-16T14:00" or only the day, as date fields write it. */
export function readClock(text: string): Clock | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?)?$/.exec(text.trim());
  if (!found) return null;
  const [year, month, day, hour, minute, second] = found.slice(1, 7).map((part) => Number(part ?? 0));
  const clock = { year, month, day, hour, minute, second };
  return exists(clock) ? clock : null;
}

export const dayText = ({ year, month, day }: Clock): string => `${year}-${two(month)}-${two(day)}`;
/** The value of a date and time field. Seconds are only written when there are any. */
export const clockText = (clock: Clock): string => `${dayText(clock)}T${two(clock.hour)}:${two(clock.minute)}${clock.second ? `:${two(clock.second)}` : ""}`;

/** What the clocks here show at a moment, and the other way round. */
export const clockHere = (time: Date): Clock => ({ year: time.getFullYear(), month: time.getMonth() + 1, day: time.getDate(), hour: time.getHours(), minute: time.getMinutes(), second: time.getSeconds() });
export const momentHere = ({ year, month, day, hour, minute, second }: Clock): Date => new Date(year, month - 1, day, hour, minute, second);

const asWorldTime = ({ year, month, day, hour, minute, second }: Clock) => Date.UTC(year, month - 1, day, hour, minute, second);
/** The moment at which a clock so many minutes ahead of world time shows this. */
export const momentAhead = (clock: Clock, minutes: number): Date => new Date(asWorldTime(clock) - minutes * 60_000);

/** The moment at which the clocks of a time zone such as "America/New_York" show this; null when nobody knows the zone. */
export function momentIn(zone: string, clock: Clock): Date | null {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat("en-GB", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
  } catch {
    return null;
  }
  const wanted = asWorldTime(clock);
  /** How far the clocks there are ahead at a moment. */
  const ahead = (moment: number) => {
    const part = Object.fromEntries(format.formatToParts(moment).map(({ type, value }) => [type, Number(value)]));
    return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second) - moment;
  };
  // Where the clocks are changed, the first answer may be an hour off; the second is not.
  return new Date(wanted - ahead(wanted - ahead(wanted)));
}

/** 20270516T120000Z, the way calendars write a moment. */
export const calendarMoment = (time: Date): string => `${time.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
