import { CONTENT_TYPE_MAP, encodeContent, type ContentType, type ContentValues } from "./content";
import { clockHere, clockText, exists, momentHere, momentIn } from "./moment";

/**
 * The way back: from what a decoder read to the kind of content and its fields.
 * Whatever is not fully understood stays plain text, because text is written into
 * a new code exactly as it was found.
 */
type Understood = { type: ContentType; values: ContentValues; /** The new code says the same in exactly the same characters. */ exact: boolean };

const fill = (type: ContentType, values: ContentValues): ContentValues => ({ ...CONTENT_TYPE_MAP[type].defaults, ...values });

/** Splits "A:1;B:2;;" at the signs that are not behind a backslash. */
function fields(body: string): [string, string][] {
  const out: [string, string][] = [];
  let key = "";
  let value = "";
  let inValue = false;
  for (let at = 0; at < body.length; at += 1) {
    const sign = body[at];
    if (sign === "\\" && at + 1 < body.length) {
      at += 1;
      if (inValue) value += body[at];
      else key += body[at];
    } else if (sign === ":" && !inValue) inValue = true;
    else if (sign === ";") {
      if (key) out.push([key.toUpperCase(), value]);
      key = value = "";
      inValue = false;
    } else if (inValue) value += sign;
    else key += sign;
  }
  if (key && inValue) out.push([key.toUpperCase(), value]);
  return out;
}

const decoded = (text: string): string | null => {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
};

/** The parts behind the "?" of a mailto, sms or wa.me address. A plus stays a plus. */
function query(text: string): Record<string, string> | null {
  const out: Record<string, string> = {};
  for (const part of text.split("&").filter(Boolean)) {
    const cut = part.indexOf("=");
    const key = decoded(cut < 0 ? part : part.slice(0, cut));
    const value = decoded(cut < 0 ? "" : part.slice(cut + 1));
    if (key === null || value === null) return null;
    out[key.toLowerCase()] = value;
  }
  return out;
}

type Line = { name: string; params: string; value: string };
/** The lines of a vCard or calendar entry; long lines may be folded over several. */
const lines = (text: string): Line[] =>
  text
    .replace(/\r?\n[ \t]/g, "")
    .split(/\r?\n/)
    .filter((line) => line.trim())
    .map((line) => {
      const cut = line.indexOf(":");
      const head = cut < 0 ? line : line.slice(0, cut);
      const [name, ...params] = head.split(";");
      return { name: name.trim().toUpperCase(), params: params.join(";").toUpperCase(), value: cut < 0 ? "" : line.slice(cut + 1) };
    });
const unescaped = (value: string) => value.replace(/\\([nN\\;,])/g, (_all, sign: string) => (sign === "n" || sign === "N" ? "\n" : sign));
const parts = (value: string) => (value.match(/(?:\\.|[^;\\])*(?:;|$)/g) ?? []).map((part) => unescaped(part.replace(/;$/, "").trim()));

function readCard(text: string): ContentValues | null {
  const values: ContentValues = {};
  let names: string[] = [];
  let full = "";
  for (const { name, params, value } of lines(text)) {
    if (["BEGIN", "END", "VERSION", "PRODID", "REV"].includes(name)) continue;
    const plain = unescaped(value.trim());
    if (name === "N") names = parts(value);
    else if (name === "FN") full = plain;
    else if (name === "ORG" && !values.org) values.org = parts(value).filter(Boolean).join(", ");
    else if (name === "TITLE" && !values.title) values.title = plain;
    else if (name === "TEL") {
      const number = plain.replace(/^tel:/i, "");
      const key = /WORK/.test(params) && !values.work ? "work" : !values.mobile ? "mobile" : "work";
      if (values[key]) return null;
      values[key] = number;
    } else if (name === "EMAIL" && !values.email) values.email = plain;
    else if (name === "URL" && !values.website) values.website = plain;
    else if (name === "ADR" && values.street === undefined) {
      const [, extra = "", street = "", city = "", region = "", zip = "", country = ""] = parts(value);
      Object.assign(values, { street: [extra, street].filter(Boolean).join(", "), city, region, zip, country });
    } else if (name === "NOTE" && !values.note) values.note = plain;
    else return null; // a photo, a birthday: nothing here to hold it
  }
  const [last = "", first = "", ...rest] = names;
  if (rest.some(Boolean)) return null;
  if (first || last) Object.assign(values, { firstName: first, lastName: last });
  else if (full && full !== values.org) {
    const cut = full.lastIndexOf(" ");
    Object.assign(values, cut < 0 ? { firstName: full } : { firstName: full.slice(0, cut), lastName: full.slice(cut + 1) });
  }
  return values.firstName || values.lastName || values.org ? values : null;
}

/** A calendar time as the value of a date and time field, in the time zone of this device. */
function localTime(value: string, zone: string | undefined): string | null {
  const found = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/.exec(value.trim());
  if (!found) return null;
  const [year, month, day, hour, minute, second] = found.slice(1, 7).map((part) => Number(part ?? 0));
  const clock = { year, month, day, hour, minute, second };
  if (!exists(clock)) return null;
  // Without a zone the event is meant for the clocks of whoever reads it.
  const time = found[7] ? momentIn("UTC", clock) : zone ? momentIn(zone, clock) : momentHere(clock);
  return time && clockText(clockHere(time));
}
function day(value: string, shift: number): string | null {
  const found = /^(\d{4})(\d{2})(\d{2})$/.exec(value.trim());
  if (!found) return null;
  return new Date(Date.UTC(Number(found[1]), Number(found[2]) - 1, Number(found[3]) + shift)).toISOString().slice(0, 10);
}

function readEvent(text: string): ContentValues | null {
  const body = /BEGIN:VEVENT[\s\S]*?END:VEVENT/i.exec(text)?.[0];
  if (!body) return null;
  const values: ContentValues = {};
  let start = "";
  let end = "";
  let allDay = false;
  const zones: Record<string, string | undefined> = {};
  for (const { name, params, value } of lines(body)) {
    const plain = unescaped(value.trim());
    zones[name] = /(?:^|;)TZID="?([^;"]+)/.exec(params)?.[1];
    if (["BEGIN", "END", "UID", "DTSTAMP", "CREATED", "SEQUENCE", "STATUS", "TRANSP"].includes(name)) continue;
    if (name === "SUMMARY") values.title = plain;
    else if (name === "LOCATION") values.location = plain;
    else if (name === "DESCRIPTION") values.description = plain;
    else if (name === "DTSTART") {
      start = value.trim();
      allDay = /^\d{8}$/.test(start);
    } else if (name === "DTEND") end = value.trim();
    else return null; // repeats, alarms
  }
  const from = allDay ? day(start, 0) : localTime(start, zones.DTSTART);
  // The end of an all-day event is the first day it is over.
  const to = end ? (allDay ? day(end, -1) : localTime(end, zones.DTEND)) : from;
  if (!from || !to || !values.title) return null;
  return { ...values, start: allDay ? `${from}T00:00` : from, end: allDay ? `${to}T00:00` : to, allDay: String(allDay) };
}

function guess(text: string): { type: ContentType; values: ContentValues } | null {
  if (/^wifi:/i.test(text)) {
    const found = Object.fromEntries(fields(text.slice(5)));
    if (!found.S || Object.keys(found).some((key) => !["T", "S", "P", "H"].includes(key))) return null;
    // A password without a kind of security: whatever is meant, an open network is not.
    if (!found.T && found.P) return null;
    const security = (found.T ?? "nopass").toUpperCase();
    if (!["WPA", "WPA2", "WPA3", "SAE", "WEP", "NOPASS", ""].includes(security)) return null;
    return {
      type: "wifi",
      values: { ssid: found.S, security: security === "WEP" ? "WEP" : security.startsWith("WPA") || security === "SAE" ? "WPA" : "nopass", password: found.P ?? "", hidden: String(/^true$/i.test(found.H ?? "")) },
    };
  }
  const chat = /^https?:\/\/(?:wa\.me\/(\d+)|(?:api|web)\.whatsapp\.com\/send)\/?(?:\?(.*))?$/i.exec(text);
  if (chat) {
    const more = query(chat[2] ?? "");
    const digits = chat[1] ?? more?.phone?.replace(/\D/g, "");
    if (more && digits && Object.keys(more).every((key) => ["text", "phone"].includes(key))) return { type: "whatsapp", values: { phone: `+${digits}`, message: more.text ?? "" } };
  }
  if (/^https?:\/\//i.test(text) && !/\s/.test(text)) return { type: "url", values: { url: text } };
  const mail = /^mailto:([^?]*)(?:\?([\s\S]*))?$/i.exec(text);
  if (mail) {
    const more = query(mail[2] ?? "");
    const to = decoded(mail[1]);
    return more && to && Object.keys(more).every((key) => ["subject", "body"].includes(key)) ? { type: "email", values: { to, subject: more.subject ?? "", body: (more.body ?? "").replace(/\r\n/g, "\n") } } : null;
  }
  if (/^matmsg:/i.test(text)) {
    const found = Object.fromEntries(fields(text.slice(7)));
    return found.TO && Object.keys(found).every((key) => ["TO", "SUB", "BODY"].includes(key)) ? { type: "email", values: { to: found.TO, subject: found.SUB ?? "", body: found.BODY ?? "" } } : null;
  }
  const call = /^tel:([^;?]+)$/i.exec(text);
  if (call) return { type: "phone", values: { phone: decoded(call[1]) ?? call[1] } };
  const message = /^smsto:([^:]+)(?::([\s\S]*))?$/i.exec(text);
  if (message) return { type: "sms", values: { phone: message[1], message: message[2] ?? "" } };
  const sms = /^sms:([^?]+)(?:\?([\s\S]*))?$/i.exec(text);
  if (sms) {
    const more = query(sms[2] ?? "");
    return more && Object.keys(more).every((key) => key === "body") ? { type: "sms", values: { phone: sms[1], message: more.body ?? "" } } : null;
  }
  if (/^begin:vcard/i.test(text)) {
    const values = readCard(text);
    return values && { type: "vcard", values };
  }
  if (/^begin:(?:vcalendar|vevent)/i.test(text)) {
    const values = readEvent(text);
    return values && { type: "event", values };
  }
  const degrees = String.raw`(-?\d+(?:\.\d+)?)`;
  const place = new RegExp(String.raw`^geo:${degrees},${degrees}(?:\?q=${degrees},${degrees}(?:\(([\s\S]*)\))?)?$`, "i").exec(text);
  // Behind "q=" may stand an address to look for, and then the figures before it are only 0,0.
  if (place && (place[3] === undefined || (Number(place[3]) === Number(place[1]) && Number(place[4]) === Number(place[2])))) {
    return { type: "geo", values: { lat: place[1], lng: place[2], label: decoded(place[5] ?? "") ?? "" } };
  }
  return null;
}

export function readPayload(text: string): Understood {
  const found = guess(text);
  if (found) {
    const values = fill(found.type, found.values);
    const { payload } = encodeContent(found.type, values);
    if (payload !== null) return { type: found.type, values, exact: payload === text };
  }
  return { type: "text", values: fill("text", { text }), exact: true };
}
