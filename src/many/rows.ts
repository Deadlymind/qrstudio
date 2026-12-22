import type { Table } from "@/files/csv";
import { CONTENT_TYPE_MAP, CONTENT_TYPES, encodeContent, isContentType, type ContentType, type ContentValues, type EncodeResult } from "@/qr/content";
import { clockHere, clockText, dayText, momentAhead } from "@/qr/moment";
import { isTime, orderOf, readWhen, type When } from "./when";

/** Turns the rows of a table into contents: which column fills which field, and what is wrong with a row. */

/** The column for each field; -1 leaves the field empty. */
export type Mapping = Readonly<Record<string, number>>;
/** In place of a column: somebody has to say which one it is. */
export const unsure = -2;
/** How the language of the page calls something. */
type Say = (text: string) => string;
const asIs: Say = (text) => text;

type Column = { key: string; label: string };
/** The time of an event often has a column of its own. */
const times: readonly Column[] = [{ key: "startTime", label: "Start time" }, { key: "endTime", label: "End time" }];
/** What a column can fill. */
export const columnsOf = (type: ContentType): readonly Column[] => {
  const { fields } = CONTENT_TYPE_MAP[type];
  return type === "event" ? fields.flatMap((field) => [field, ...times.filter(({ key }) => key === `${field.key}Time`)]) : fields;
};
export type Row = { values: ContentValues; result: EncodeResult; /** What its file is called. */ name: string };

const phone = ["phone", "phone number", "telephone", "tel", "mobile", "cell", "number"];
/** What people write above such a column, the surest names first. */
const headings: Partial<Record<ContentType, Record<string, readonly string[]>>> & { any: Record<string, readonly string[]> } = {
  any: {
    url: ["url", "link", "address", "web address", "website", "site", "href", "page"],
    text: ["text", "content", "message", "note"],
    to: ["email", "e-mail", "mail", "email address", "to"],
    subject: ["subject"],
    body: ["body", "message", "text"],
    phone,
    message: ["message", "text", "body"],
    lat: ["latitude", "lat"],
    lng: ["longitude", "lng", "lon", "long"],
  },
  wifi: { ssid: ["ssid", "network", "network name", "wifi", "wi-fi", "name"], security: ["security", "encryption", "type"], password: ["password", "pass", "key"], hidden: ["hidden"] },
  vcard: {
    firstName: ["first name", "firstname", "given name", "first", "name"],
    lastName: ["last name", "lastname", "surname", "family name", "last"],
    org: ["company", "organisation", "organization", "org"],
    title: ["job title", "title", "role", "position", "job"],
    mobile: ["mobile", "mobile phone", "cell", "phone", "phone number", "telephone"],
    work: ["work phone", "office phone", "work", "office"],
    email: ["email", "e-mail", "mail", "email address"],
    website: ["website", "url", "web", "link"],
    street: ["street", "address"],
    city: ["city", "town"],
    region: ["region", "state", "county", "province"],
    zip: ["postal code", "postcode", "post code", "zip", "zip code"],
    country: ["country"],
    note: ["note", "notes", "comment"],
  },
  geo: { label: ["label", "place", "name", "title"] },
  event: {
    title: ["title", "event", "event title", "name"],
    start: ["start", "starts", "start date", "from", "date", "day"],
    startTime: ["start time", "time"],
    end: ["end", "ends", "end date", "until", "to"],
    endTime: ["end time"],
    allDay: ["all day", "all-day", "allday"],
    location: ["location", "place", "where", "venue"],
    description: ["description", "details", "notes"],
  },
};

const plain = (name: string) => name.trim().toLowerCase().replace(/[_\s]+/g, " ");
const fileNames = ["file name", "filename", "file"];
const callNames = ["name", "label", "title", "id"];

/** Tells whether a cell is a usual name for a column. */
export function knownHeading(say: Say = asIs): (cell: string) => boolean {
  const labels = CONTENT_TYPES.flatMap(({ id }) => columnsOf(id).map(({ label }) => label));
  const names = new Set([...Object.values(headings).flatMap((fields) => Object.values(fields).flat()), ...fileNames, ...callNames, ...[...labels, "Name", "File names"].flatMap((label) => [plain(label), plain(say(label))])]);
  return (cell) => names.has(plain(cell));
}

/** Finds the column for every field by its heading, and for the first field by what stands in it. */
export function matchColumns(type: ContentType, { head, rows }: Table, say: Say = asIs): Mapping {
  const names = head.map(plain);
  const taken = new Set<number>();
  const out: Record<string, number> = {};
  for (const { key, label } of columnsOf(type)) {
    const known = [plain(label), plain(say(label)), ...(headings[type]?.[key] ?? headings.any[key] ?? [])];
    const at = known.map((name) => names.findIndex((each, index) => each === name && !taken.has(index))).find((index) => index >= 0) ?? -1;
    out[key] = at;
    if (at >= 0) taken.add(at);
  }
  const main = CONTENT_TYPE_MAP[type].fields[0].key;
  if (out[main] < 0 && head.length) {
    const first = rows.slice(0, 20);
    const fits = (index: number) => first.filter((row) => encodeContent(type, { ...CONTENT_TYPE_MAP[type].defaults, ...(type === "wifi" ? { security: "nopass" } : {}), [main]: row[index] ?? "" }).payload !== null).length;
    const free = head.map((_name, index) => index).filter((index) => !taken.has(index));
    const best = free.reduce((a, b) => (fits(b) > fits(a) ? b : a), free[0] ?? 0);
    out[main] = best;
    taken.add(best);
  }
  // "Date, Start, End": the last two are only times.
  const date = type === "event" && out.startTime < 0 ? names.findIndex((name, index) => !taken.has(index) && ["date", "day", plain(say("Date"))].includes(name)) : -1;
  const timed = rows.slice(0, 20).map((row) => row[out.start] ?? "").filter((cell) => cell.trim());
  if (date >= 0 && timed.length && timed.every(isTime)) Object.assign(out, { start: date, startTime: out.start });
  // A network without its password would be an open one. That is not guessed while a column is left that may hold it.
  if (type === "wifi" && out.password < 0) {
    const called = nameColumn(type, { head }, out, say);
    if (head.some((_name, index) => !taken.has(index) && index !== called)) out.password = unsure;
  }
  return out;
}

/** The column that gives the files their names, or -1 to name them after what they hold. */
export function nameColumn(type: ContentType, { head }: Pick<Table, "head">, mapping: Mapping, say: Say = asIs): number {
  const names = head.map(plain);
  // The title of a person is what they do, not what they are called.
  const wanted = [...fileNames, plain(say("File names")), ...callNames, plain(say("Name"))].filter((name) => type !== "vcard" || name !== "title");
  const at = wanted.map((name) => names.indexOf(name)).find((index) => index >= 0);
  if (at !== undefined) return at;
  // Networks, people and events are called something themselves.
  if (type === "wifi" || type === "vcard" || type === "event") return -1;
  const used = new Set(Object.values(mapping));
  return head.findIndex((_name, index) => !used.has(index));
}

const yes = (value: string) => /^(?:true|yes|y|1|x|ja|oui|sí|si|sim|s|j|да|так|tak|evet|e|ya|có|نعم|ہاں|हाँ|हां|হ্যাঁ|はい|예|네|是)$/i.test(value.trim());

type Cells = { values: ContentValues; /** What is wrong with a cell itself, before it becomes a content. */ errors: Record<string, string> };

/** The fields of an event out of cells that hold days and times in the way people write them. */
function eventOf(cells: ContentValues, order: ReturnType<typeof orderOf>, language: string): Cells {
  const { startTime = "", endTime = "", ...values } = cells;
  const errors: Cells["errors"] = {};
  const read = (key: "start" | "end", time: string, after?: When): When | null => {
    const text = [values[key], time].map((part) => part.trim()).filter(Boolean).join(" ");
    const found = text ? readWhen(text, order, language, after) : (after ?? null);
    if (found === "unclear") errors[key] = "The day and the month could be swapped. Write it like 2027-05-16.";
    else if (!found && text) errors[key] = "Write it like 2027-05-16 14:00.";
    return found === "unclear" ? null : found;
  };
  const start = read("start", startTime);
  const end = start && read("end", endTime, start);
  if (!start || !end) return { values, errors };
  // Without any time it can only be the whole day.
  const allDay = yes(values.allDay) || (start.day && end.day);
  if (!allDay && start.day) errors.start = "The end has a time, so the start needs one too.";
  if (!allDay && end.day) errors.end = "The start has a time, so the end needs one too.";
  const written = ({ clock, ahead }: When) => (allDay ? `${dayText(clock)}T00:00` : clockText(ahead === undefined ? clock : clockHere(momentAhead(clock, ahead))));
  return { values: { ...values, allDay: String(allDay), start: written(start), end: written(end) }, errors };
}

/** The fields of a network. It is open only when the table says so. */
function networkOf(values: ContentValues, { password }: Mapping): Cells {
  const wanted = values.security.trim().toUpperCase();
  const open = /^(?:NONE|OPEN|NOPASS|NO|-)$/.test(wanted) || (!wanted && !values.password && password !== unsure);
  const security = wanted.startsWith("WEP") ? "WEP" : open ? "nopass" : "WPA";
  return { values: { ...values, security, hidden: String(yes(values.hidden)) }, errors: !open && password === unsure ? { password: "Choose the column that holds the password." } : {} };
}

/** What a row is called when no column names it. */
function calledAfter(type: ContentType, values: ContentValues): string {
  if (type === "vcard") return [values.firstName, values.lastName].map((part) => part.trim()).filter(Boolean).join(" ") || values.org.trim();
  if (type === "geo") return values.label.trim() || [values.lat, values.lng].map((part) => part.trim()).filter(Boolean).join(", ");
  const main = values[CONTENT_TYPE_MAP[type].fields[0].key].trim();
  return type === "url" ? main.replace(/^(?:https?:[/\\]*)?(?:www\.)?/i, "") : main;
}

/** The language a table is most likely written in: that of the page, or beside an English page that of the browser, which also tells the country. */
export const tableLanguage = (page: string): string => (page === "en" ? globalThis.navigator?.language || page : page);

export const mostRows = 2000;

/** `language` is the one the table is most likely written in. */
export function rowsOf(type: ContentType, { rows }: Table, mapping: Mapping, names: number, language = "en"): Row[] {
  const { defaults } = CONTENT_TYPE_MAP[type];
  const columns = columnsOf(type);
  const cell = (row: readonly string[], key: string) => (mapping[key] >= 0 ? (row[mapping[key]] ?? "") : "");
  const order = type === "event" ? orderOf(rows.flatMap((row) => [cell(row, "start"), cell(row, "end")]), language) : "unclear";
  return rows.slice(0, mostRows).map((row) => {
    const given = { ...defaults, ...Object.fromEntries(columns.map(({ key }) => [key, cell(row, key)])) };
    const { values, errors } = type === "event" ? eventOf(given, order, language) : type === "wifi" ? networkOf(given, mapping) : { values: given, errors: {} };
    const encoded = encodeContent(type, values);
    const result = Object.keys(errors).length ? { payload: null, errors, empty: false } : encoded;
    return { values, result, name: (names >= 0 && (row[names] ?? "").trim()) || calledAfter(type, values) };
  });
}

/** Which column goes where, set by hand. It holds as long as the table keeps its headings, which `shape` names. */
type Columns = { shape: string; mapping: Mapping; names: number };
/** Whether the first row names the columns, once somebody has said so. It holds as long as that row stays the same. */
type Heading = { first: string; is: boolean };
/** What this browser keeps of a table. */
export type Sheet = { text: string; type: ContentType; columns: Columns | null; heading?: Heading };

const isHeading = (value: unknown): value is Heading => !!value && typeof value === "object" && "first" in value && typeof value.first === "string" && "is" in value && typeof value.is === "boolean";

/** Makes a safe table out of whatever was kept, or null. */
export function readSheet(value: unknown): Sheet | null {
  if (!value || typeof value !== "object") return null;
  const { text, type, columns, heading } = value as Record<string, unknown>;
  if (typeof text !== "string" || !isContentType(type)) return null;
  const { shape, mapping, names } = (columns && typeof columns === "object" ? columns : {}) as Record<string, unknown>;
  const whole = typeof shape === "string" && Number.isInteger(names) && !!mapping && typeof mapping === "object" && Object.values(mapping).every(Number.isInteger);
  return { text, type, columns: whole ? { shape, names: names as number, mapping: mapping as Mapping } : null, ...(isHeading(heading) ? { heading } : {}) };
}

/** Signs for the trees of a park. The first table there is, so that everybody sees how it works. */
export const sampleTable = `Name,Link
Old oak,https://example.com/trees/old-oak
Not the old oak,https://example.com/trees/not-the-old-oak
Beech by the pond,https://example.com/trees/pond-beech
Lime with the swing,https://example.com/trees/swing
Planted by Minna,https://example.com/trees/minna
Gerald's favourite,https://example.com/trees/gerald
Bent but happy,https://example.com/trees/bent-but-happy
Eaten by the goat,https://example.com/trees/goat
Will be tall one day,https://example.com/trees/one-day
`;
