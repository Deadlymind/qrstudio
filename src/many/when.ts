import { plainFigures } from "@/qr/figures";
import { exists, type Clock } from "@/qr/moment";

/** Reads days and times the way people write them in tables. What can be read in two ways is asked back, never guessed. */

/** A moment as a table gives it. `ahead` is how many minutes its clocks are ahead of world time, when it says so. */
export type When = { clock: Clock; /** No time of day was given. */ day: boolean; ahead?: number };
/** Which of the two figures in 5/6/2027 is the day. */
export type Order = "day" | "month" | "unclear";

/** Months by their names in English and in the language of the page. */
const known = new Map<string, ReadonlyMap<string, number>>();
function monthsIn(language: string): ReadonlyMap<string, number> {
  let names = known.get(language);
  if (!names) {
    const list = new Map([["sept", 9]]);
    for (const tag of new Set([language, "en"])) {
      // Russian and others write a month in another form when a day stands beside it.
      for (const shape of [{ month: "long" }, { month: "short" }, { month: "long", day: "numeric" }, { month: "short", day: "numeric" }] as const) {
        const format = new Intl.DateTimeFormat(tag, { ...shape, timeZone: "UTC" });
        for (let month = 0; month < 12; month += 1) {
          const name = format.formatToParts(Date.UTC(2027, month, 15)).find(({ type }) => type === "month")?.value ?? "";
          if (/\p{L}/u.test(name)) list.set(name.toLowerCase().replace(/\.$/, ""), month + 1);
        }
      }
    }
    names = list;
    known.set(language, names);
  }
  return names;
}

/** East Asian dates write the words for year, month and day between the figures. */
const tidy = (text: string) =>
  plainFigures(text)
    .replace(/(\d)\s*[年년月월]\s*(?=\d)/g, "$1-")
    .replace(/(\d)\s*[日일]/g, "$1 ")
    .replace(/\s+/g, " ")
    .trim();

/** "27-05-16" could begin with the year as well, so a short year needs slashes. */
const slashed = /^(\d{1,2})([-/])(\d{1,2})\2(\d{4}|(?<=\/)\d{2})(?!\d)/;

/** Finds out from a whole column whether its days or its months come first; else from the language. */
export function orderOf(cells: readonly string[], language: string): Order {
  let [day, month] = [false, false];
  for (const cell of cells) {
    const found = slashed.exec(tidy(cell).replace(/^\p{L}+\.?,? (?=\d)/u, ""));
    if (!found) continue;
    if (Number(found[1]) > 12) day = true;
    else if (Number(found[3]) > 12) month = true;
  }
  if (day !== month) return day ? "day" : "month";
  // In English it depends on the country, and East Asia begins with the year.
  return day || /^(?:en(?:-(?:US|CA|PH))?$|(?:ja|ko|zh)\b)/.test(language) ? "unclear" : "day";
}

/** A day at the beginning of a text, and what stands behind it. */
function readDay(text: string, order: Order, language: string): { year: number; month: number; day: number; rest: string } | "unclear" | null {
  const full = (year: string) => Number(year) + (year.length === 2 ? 2000 : 0);
  const out = (found: RegExpExecArray, source: string, year: string, month: number, day: string) => ({ year: full(year), month, day: Number(day), rest: source.slice(found[0].length) });
  let found = /^(\d{4}) ?([-/.]) ?(\d{1,2}) ?\2 ?(\d{1,2})(?!\d)\.?/.exec(text);
  if (found) return out(found, text, found[1], Number(found[3]), found[4]);
  const months = monthsIn(language);
  const named = (name: string) => months.get(name.toLowerCase());
  // "May 16, 2027"
  found = /^(\p{L}[\p{L}\p{M}]*)\.? (\d{1,2})(?:st|nd|rd|th)?,? (\d{4})(?!\d)/u.exec(text);
  const first = found && named(found[1]);
  if (found && first) return out(found, text, found[3], first, found[2]);
  // "Sun, 16 May 2027": the name of the day says nothing new.
  const rest = text.replace(/^\p{L}[\p{L}\p{M}]*\.?,? (?=\d)/u, "");
  found = /^(\d{1,2})(?:st|nd|rd|th|\.|º)? (?:de )?(\p{L}[\p{L}\p{M}]*)\.?,? (?:de )?(\d{4})(?!\d)(?: ?[гр]\.| r\.)?/iu.exec(rest);
  const second = found && named(found[2]);
  if (found && second) return out(found, rest, found[3], second, found[1]);
  // Where dots stand between the figures, the day always comes first.
  found = /^(\d{1,2})\. ?(\d{1,2})\. ?(\d{4}|\d{2})(?!\d)\.?/.exec(rest);
  if (found) return out(found, rest, found[3], Number(found[2]), found[1]);
  found = slashed.exec(rest);
  if (!found) return null;
  const [, a, , b, year] = found;
  if (Number(a) > 12 || a === b || (Number(b) <= 12 && order === "day")) return out(found, rest, year, Number(b), a);
  if (Number(b) > 12 || order === "month") return out(found, rest, year, Number(a), b);
  return "unclear";
}

export const isTime = (cell: string): boolean => readTime(tidy(cell)) !== null;

/** "14:30", "2.30 pm", "14:30 Uhr", with the distance to world time behind it. */
function readTime(text: string): Pick<Clock, "hour" | "minute" | "second"> & { ahead?: number } | null {
  const found = /^(\d{1,2})(?:(?::|\.|h) ?(\d{2})(?::(\d{2})(?:[.,]\d+)?)?)?(?: ?(a\.?m\.?|p\.?m\.?|uhr|h)(?![a-z]))?(?: ?(z|(?:utc|gmt)? ?([+-])(\d{1,2})(?::?(\d{2}))?|utc|gmt))?$/i.exec(text);
  if (!found) return null;
  const [, hours, minutes, seconds, half, zone, sign, zoneHours, zoneMinutes] = found;
  // "14" alone could be anything.
  if (!minutes && !half) return null;
  const noon = half && /^[ap]/i.test(half) ? half[0].toLowerCase() : "";
  let hour = Number(hours);
  if (noon && (hour < 1 || hour > 12)) return null;
  if (noon) hour = (hour % 12) + (noon === "p" ? 12 : 0);
  const ahead = zone ? (sign === "-" ? -1 : 1) * (Number(zoneHours ?? 0) * 60 + Number(zoneMinutes ?? 0)) : undefined;
  return { hour, minute: Number(minutes ?? 0), second: Number(seconds ?? 0), ...(ahead === undefined ? {} : { ahead }) };
}

/**
 * What a cell means, "unclear" when it means two things, or null when it means nothing.
 * Behind the beginning of an event, `after`, a time alone is enough for its end.
 */
export function readWhen(cell: string, order: Order, language: string, after?: When): When | "unclear" | null {
  const text = tidy(cell);
  const alone = after && !after.day ? readTime(text) : null;
  if (after && alone) {
    const { ahead = after.ahead, ...time } = alone;
    const clock = { ...after.clock, ...time };
    const minutes = (each: Clock) => each.hour * 60 + each.minute;
    if (minutes(clock) >= minutes(after.clock)) return { clock, day: false, ahead };
    // From ten in the evening until two: on the next day.
    const next = new Date(Date.UTC(clock.year, clock.month - 1, clock.day + 1));
    return { clock: { ...clock, year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() }, day: false, ahead };
  }
  const day = readDay(text, order, language);
  if (!day || day === "unclear") return day;
  const { rest, ...date } = day;
  const behind = rest.replace(/^(?:,? |,|t(?=\d))/i, "").trim();
  // Something else stood right behind the figures.
  if (behind && behind === rest) return null;
  const time = behind ? readTime(behind) : { hour: 0, minute: 0, second: 0 };
  if (!time) return null;
  const { ahead, ...clock } = { ahead: undefined, ...time };
  const whole = { ...date, ...clock };
  return exists(whole) ? { clock: whole, day: !behind, ...(ahead === undefined ? {} : { ahead }) } : null;
}
