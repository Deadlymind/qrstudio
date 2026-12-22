import { CONTENT_TYPE_MAP, encodeContent, isContentType, normalizeUrl, type ContentType, type ContentValues, type EncodeResult } from "@/qr/content";
import type { Table } from "@/files/csv";

/** Turns the rows of a table into contents: which column fills which field, and what is wrong with a row. */

/** The column for each field; -1 leaves the field empty. */
export type Mapping = Readonly<Record<string, number>>;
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
    start: ["start", "starts", "start date", "from", "date"],
    end: ["end", "ends", "end date", "until", "to"],
    allDay: ["all day", "all-day", "allday"],
    location: ["location", "place", "where", "venue"],
    description: ["description", "details", "notes"],
  },
};

const plain = (name: string) => name.trim().toLowerCase().replace(/[_\s]+/g, " ");

/** Finds the column for every field by its heading, and for the first field by what stands in it. */
export function matchColumns(type: ContentType, { head, rows }: Table): Mapping {
  const names = head.map(plain);
  const taken = new Set<number>();
  const out: Record<string, number> = {};
  for (const { key, label } of CONTENT_TYPE_MAP[type].fields) {
    const known = [plain(label), ...(headings[type]?.[key] ?? headings.any[key] ?? [])];
    const at = known.map((name) => names.findIndex((each, index) => each === name && !taken.has(index))).find((index) => index >= 0) ?? -1;
    out[key] = at;
    if (at >= 0) taken.add(at);
  }
  const main = CONTENT_TYPE_MAP[type].fields[0].key;
  if (out[main] < 0 && head.length) {
    const first = rows.slice(0, 20);
    const fits = (index: number) => first.filter((row) => encodeContent(type, clean(type, { ...CONTENT_TYPE_MAP[type].defaults, [main]: row[index] ?? "" })).payload !== null).length;
    const free = head.map((_name, index) => index).filter((index) => !taken.has(index));
    const best = free.reduce((a, b) => (fits(b) > fits(a) ? b : a), free[0] ?? 0);
    out[main] = best;
  }
  return out;
}

/** The column that gives the files their names, or -1 to name them after what they hold. */
export function nameColumn({ head }: Table, mapping: Mapping): number {
  const names = head.map(plain);
  for (const wanted of ["file name", "filename", "file", "name", "title", "label", "id"]) {
    const at = names.indexOf(wanted);
    if (at >= 0) return at;
  }
  const used = new Set(Object.values(mapping));
  return head.findIndex((_name, index) => !used.has(index));
}

const yes = (value: string) => /^(?:true|yes|y|1|x)$/i.test(value.trim());

/** Puts what people write in tables into the form the fields have. */
function clean(type: ContentType, values: ContentValues): ContentValues {
  const out = { ...values };
  if (type === "wifi") {
    const wanted = out.security.trim().toUpperCase();
    out.security = wanted.startsWith("WEP") ? "WEP" : /^(?:NONE|OPEN|NOPASS|NO|-)$/.test(wanted) || (!out.password && !wanted) ? "nopass" : "WPA";
    out.hidden = String(yes(out.hidden));
  }
  if (type === "event") {
    // "16.5.2027" is how the other half writes it.
    const day = (value: string) => value.trim().replace(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/, (_all, date: string, month: string, year: string) => `${year}-${month.padStart(2, "0")}-${date.padStart(2, "0")}`);
    const time = (value: string) => day(value).replace(/^(\d{4}-\d{2}-\d{2})$/, "$1T00:00").replace(/^(\d{4}-\d{2}-\d{2})[ T]+(\d{1,2}:\d{2}).*$/, (_all, date: string, hour: string) => `${date}T${hour.padStart(5, "0")}`);
    const onlyDays = /^\d{4}-\d{2}-\d{2}$/.test(day(out.start));
    out.allDay = String(out.allDay ? yes(out.allDay) : onlyDays);
    out.start = time(out.start);
    out.end = out.end ? time(out.end) : out.start;
  }
  if (type === "geo") {
    // "48,85" is how half of Europe writes it.
    out.lat = out.lat.trim().replace(/^(-?\d+),(\d+)$/, "$1.$2");
    out.lng = out.lng.trim().replace(/^(-?\d+),(\d+)$/, "$1.$2");
  }
  return out;
}

export const mostRows = 2000;

export function rowsOf(type: ContentType, { rows }: Table, mapping: Mapping, names: number): Row[] {
  const { fields, defaults } = CONTENT_TYPE_MAP[type];
  return rows.slice(0, mostRows).map((row) => {
    const given = Object.fromEntries(fields.flatMap(({ key }) => (mapping[key] >= 0 ? [[key, row[mapping[key]] ?? ""]] : [])));
    const values = clean(type, { ...defaults, ...(type === "wifi" ? { security: "" } : {}), ...(type === "event" ? { allDay: "" } : {}), ...given });
    const result = encodeContent(type, values);
    const main = values[fields[0].key].trim();
    const named = names >= 0 ? (row[names] ?? "").trim() : "";
    return { values, result, name: named || (type === "url" ? (normalizeUrl(main) ?? main).replace(/^https?:\/\/(?:www\.)?/, "") : main) };
  });
}

/** Which column goes where, set by hand. It holds as long as the table keeps its headings, which `shape` names. */
type Columns = { shape: string; mapping: Mapping; names: number };
/** What this browser keeps of a table. */
export type Sheet = { text: string; type: ContentType; columns: Columns | null };

/** Makes a safe table out of whatever was kept, or null. */
export function readSheet(value: unknown): Sheet | null {
  if (!value || typeof value !== "object") return null;
  const { text, type, columns } = value as Record<string, unknown>;
  if (typeof text !== "string" || !isContentType(type)) return null;
  const { shape, mapping, names } = (columns && typeof columns === "object" ? columns : {}) as Record<string, unknown>;
  const whole = typeof shape === "string" && Number.isInteger(names) && !!mapping && typeof mapping === "object" && Object.values(mapping).every(Number.isInteger);
  return { text, type, columns: whole ? { shape, names: names as number, mapping: mapping as Mapping } : null };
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
