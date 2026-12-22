/**
 * QR content types: field definitions, validation and payload encoding.
 * Every payload is a standard, static format understood by native phone
 * camera apps. Nothing here talks to a server, so codes never expire.
 */
import { plainFigures, readDegrees } from "./figures";
import { calendarMoment, momentHere, readClock } from "./moment";

export type ContentType =
  | "url"
  | "text"
  | "wifi"
  | "email"
  | "phone"
  | "sms"
  | "whatsapp"
  | "vcard"
  | "geo"
  | "event";

type FieldKind =
  | "text"
  | "textarea"
  | "email"
  | "tel"
  | "url"
  | "number"
  | "password"
  | "select"
  | "checkbox"
  | "datetime-local";

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  placeholder?: string;
  required?: boolean;
  /** Occupy half a row on wide screens. */
  half?: boolean;
  options?: { value: string; label: string }[];
  hint?: string;
  maxLength?: number;
}

export type ContentValues = Record<string, string>;

interface ContentTypeDef {
  id: ContentType;
  label: string;
  description: string;
  fields: FieldDef[];
  defaults: ContentValues;
}

export const CONTENT_TYPES: ContentTypeDef[] = [
  {
    id: "url",
    label: "Website",
    description: "Open a web page",
    fields: [
      {
        key: "url",
        label: "Website URL",
        kind: "url",
        placeholder: "example.com/page",
        required: true,
        hint: "https:// is added automatically if you leave it out.",
        maxLength: 2000,
      },
    ],
    defaults: { url: "" },
  },
  {
    id: "text",
    label: "Text",
    description: "Show plain text",
    fields: [
      {
        key: "text",
        label: "Text",
        kind: "textarea",
        placeholder: "Type any message…",
        required: true,
        maxLength: 2000,
      },
    ],
    defaults: { text: "" },
  },
  {
    id: "wifi",
    label: "Wi-Fi",
    description: "Join a network",
    fields: [
      { key: "ssid", label: "Network name (SSID)", kind: "text", required: true, placeholder: "MyHomeWiFi", maxLength: 32 },
      {
        key: "security",
        label: "Security",
        kind: "select",
        half: true,
        options: [
          { value: "WPA", label: "WPA / WPA2 / WPA3" },
          { value: "WEP", label: "WEP" },
          { value: "nopass", label: "None (open)" },
        ],
      },
      { key: "password", label: "Password", kind: "password", half: true, placeholder: "••••••••", maxLength: 64 },
      { key: "hidden", label: "Hidden network", kind: "checkbox" },
    ],
    defaults: { ssid: "", security: "WPA", password: "", hidden: "false" },
  },
  {
    id: "email",
    label: "Email",
    description: "Compose an email",
    fields: [
      { key: "to", label: "Email address", kind: "email", required: true, placeholder: "hello@example.com" },
      { key: "subject", label: "Subject", kind: "text", placeholder: "Optional", maxLength: 200 },
      { key: "body", label: "Message", kind: "textarea", placeholder: "Optional", maxLength: 1000 },
    ],
    defaults: { to: "", subject: "", body: "" },
  },
  {
    id: "phone",
    label: "Phone",
    description: "Start a call",
    fields: [
      {
        key: "phone",
        label: "Phone number",
        kind: "tel",
        required: true,
        placeholder: "+1 555 123 4567",
        hint: "Include the country code for international use.",
      },
    ],
    defaults: { phone: "" },
  },
  {
    id: "sms",
    label: "SMS",
    description: "Send a text message",
    fields: [
      { key: "phone", label: "Phone number", kind: "tel", required: true, placeholder: "+1 555 123 4567" },
      { key: "message", label: "Message", kind: "textarea", placeholder: "Optional pre-filled text", maxLength: 500 },
    ],
    defaults: { phone: "", message: "" },
  },
  {
    id: "whatsapp",
    label: "WhatsApp",
    description: "Open a chat",
    fields: [
      {
        key: "phone",
        label: "WhatsApp number",
        kind: "tel",
        required: true,
        placeholder: "+44 7700 900123",
        hint: "International format with country code.",
      },
      { key: "message", label: "Message", kind: "textarea", placeholder: "Optional pre-filled text", maxLength: 500 },
    ],
    defaults: { phone: "", message: "" },
  },
  {
    id: "vcard",
    label: "Contact",
    description: "Save a vCard",
    fields: [
      { key: "firstName", label: "First name", kind: "text", half: true, required: true, maxLength: 60 },
      { key: "lastName", label: "Last name", kind: "text", half: true, maxLength: 60 },
      { key: "org", label: "Company", kind: "text", half: true, maxLength: 100 },
      { key: "title", label: "Job title", kind: "text", half: true, maxLength: 100 },
      { key: "mobile", label: "Mobile", kind: "tel", half: true, placeholder: "+1 555 123 4567" },
      { key: "work", label: "Work phone", kind: "tel", half: true },
      { key: "email", label: "Email", kind: "email", half: true },
      { key: "website", label: "Website", kind: "url", half: true, placeholder: "https://" },
      { key: "street", label: "Street", kind: "text", maxLength: 120 },
      { key: "city", label: "City", kind: "text", half: true, maxLength: 60 },
      { key: "region", label: "State / Region", kind: "text", half: true, maxLength: 60 },
      { key: "zip", label: "Postal code", kind: "text", half: true, maxLength: 20 },
      { key: "country", label: "Country", kind: "text", half: true, maxLength: 60 },
      { key: "note", label: "Note", kind: "textarea", maxLength: 300 },
    ],
    defaults: {
      firstName: "",
      lastName: "",
      org: "",
      title: "",
      mobile: "",
      work: "",
      email: "",
      website: "",
      street: "",
      city: "",
      region: "",
      zip: "",
      country: "",
      note: "",
    },
  },
  {
    id: "geo",
    label: "Location",
    description: "Open a map pin",
    fields: [
      { key: "lat", label: "Latitude", kind: "number", half: true, required: true, placeholder: "48.8584" },
      { key: "lng", label: "Longitude", kind: "number", half: true, required: true, placeholder: "2.2945" },
      { key: "label", label: "Place label", kind: "text", placeholder: "Optional, e.g. Eiffel Tower", maxLength: 80 },
    ],
    defaults: { lat: "", lng: "", label: "" },
  },
  {
    id: "event",
    label: "Event",
    description: "Add to calendar",
    fields: [
      { key: "title", label: "Event title", kind: "text", required: true, maxLength: 120 },
      { key: "start", label: "Starts", kind: "datetime-local", half: true, required: true },
      { key: "end", label: "Ends", kind: "datetime-local", half: true, required: true },
      { key: "allDay", label: "All-day event", kind: "checkbox" },
      { key: "location", label: "Location", kind: "text", maxLength: 150 },
      { key: "description", label: "Description", kind: "textarea", maxLength: 500 },
    ],
    defaults: { title: "", start: "", end: "", allDay: "false", location: "", description: "" },
  },
];

export const CONTENT_TYPE_MAP: Record<ContentType, ContentTypeDef> = Object.fromEntries(
  CONTENT_TYPES.map((t) => [t.id, t]),
) as Record<ContentType, ContentTypeDef>;

export const isContentType = (value: unknown): value is ContentType => typeof value === "string" && Object.hasOwn(CONTENT_TYPE_MAP, value);

/** The fields of a type and nothing else, as strings, whatever was stored. */
export function readContent(type: ContentType, value: unknown): ContentValues {
  const from = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const base = CONTENT_TYPE_MAP[type].defaults;
  return Object.fromEntries(Object.keys(base).map((key) => [key, typeof from[key] === "string" ? from[key] : base[key]]));
}

export function defaultContents(): Record<ContentType, ContentValues> {
  return Object.fromEntries(CONTENT_TYPES.map((t) => [t.id, { ...t.defaults }])) as Record<
    ContentType,
    ContentValues
  >;
}

export interface EncodeResult {
  /** The string to encode, or null when input is invalid / incomplete. */
  payload: string | null;
  /** Field-level validation messages. */
  errors: Record<string, string>;
  /** True when the form is simply not filled in yet (no need to shout). */
  empty: boolean;
}

/* ------------------------------------------------------------------ */
/* Validation helpers                                                   */
/* ------------------------------------------------------------------ */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isValidEmail(v: string) {
  return EMAIL_RE.test(v.trim());
}

/** Normalises a phone number to `+digits` / `digits`; returns null when invalid. */
export function normalizePhone(v: string): string | null {
  // "+44 (0) 7700 900123": the (0) is dialled only inside the country, never after the country code.
  const trimmed = plainFigures(v).trim().replace(/^((?:\+|00)[\d\s.\-/]*)\(\s*0\s*\)/, "$1");
  if (!/^\+?[\d\s().\-/]+$/.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 3 || digits.length > 15) return null;
  return (trimmed.startsWith("+") ? "+" : "") + digits;
}

/** An address that is written as RFC 3986 asks: ASCII only, with two slashes and a name behind them. */
const written = /^(?:https?|ftp):\/\/(?![/?#])[\w\-.~:/?#[\]@!$&'()*+,;=%]+$/i;

/**
 * The address as a browser would send it, with https:// when that is missing; null when it is none.
 * Browsers forgive "https:example.com" and "müller.de/straße", but the camera of a phone hands on
 * exactly what the code says, and an address may only hold ASCII. What is right already stays as it is.
 */
export function normalizeUrl(v: string): string | null {
  let s = v.trim();
  // A line break would vanish without a word. "a@example.com" is somebody's mail, not a page.
  if (!s || /[\t\r\n]/.test(s) || /^[^\s/:@]+@[^\s/:@]+$/.test(s)) return null;
  // "example.com:8080/path" starts like a scheme but is a host and a port.
  if (!/^[a-z][a-z0-9+.-]*:(?!\d{1,5}(?:[/?#]|$))/i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    if (!["http:", "https:", "ftp:"].includes(u.protocol)) return null;
    const host = u.hostname;
    if (!host) return null;
    // "3.50" is a price. Browsers make 3.0.0.50 of it.
    const isIp = (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) && s.includes(host)) || host.startsWith("[");
    // The browser writes a non-Latin ending in its xn-- form, which may hold digits (.рф is xn--p1ai).
    if (!isIp && host !== "localhost" && !/\.(?:[a-z-]{2,}|xn--[a-z0-9-]+)$/i.test(host)) return null;
    if (written.test(s)) return s;
    const sent = u.href.replace(/[^\w\-.~:/?#[\]@!$&'()*+,;=%]/g, encodeURIComponent);
    // Nobody typed the slash at the end of a bare name.
    return /^[a-z]+:[/\\]*[^/\\?#]+$/i.test(s) ? sent.replace(/\/$/, "") : sent;
  } catch {
    return null;
  }
}

/** Escape for MECARD-style Wi-Fi strings (\ ; , " :). */
function escapeWifi(v: string) {
  return v.replace(/([\\;,":])/g, "\\$1");
}

/** Escape for vCard / iCalendar text values. */
function escapeText(v: string) {
  return v.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** A `datetime-local` value as an iCalendar UTC timestamp. */
function toIcsUtc(local: string): string | null {
  const clock = readClock(local);
  return clock && calendarMoment(momentHere(clock));
}

function toIcsDate(local: string, later = 0): string | null {
  const clock = readClock(local);
  return clock && new Date(Date.UTC(clock.year, clock.month - 1, clock.day + later)).toISOString().slice(0, 10).replace(/-/g, "");
}

/* ------------------------------------------------------------------ */
/* Encoders                                                            */
/* ------------------------------------------------------------------ */

function result(payload: string | null, errors: Record<string, string> = {}, empty = false): EncodeResult {
  return { payload: Object.keys(errors).length ? null : payload, errors, empty };
}

/** What is wrong with a field, or with the first one that has a mistake, in the language of `say`. The only figure in these texts is how much a field holds. */
export function problemOf(type: ContentType, { errors }: EncodeResult, say: (text: string, values: { count: number }) => string, key = Object.keys(errors)[0]): string | undefined {
  const text = errors[key];
  return text && say(text, { count: CONTENT_TYPE_MAP[type].fields.find((field) => field.key === key)?.maxLength ?? 0 });
}

export function encodeContent(type: ContentType, v: ContentValues): EncodeResult {
  const val = (k: string) => (v[k] ?? "").trim();
  const errors: Record<string, string> = {};

  // Enforce declared max lengths for every type.
  for (const f of CONTENT_TYPE_MAP[type].fields) {
    // The password of an open network is neither shown nor used, so its length must not block the code.
    if (type === "wifi" && f.key === "password" && v.security === "nopass") continue;
    if (f.maxLength && (v[f.key] ?? "").length > f.maxLength) {
      errors[f.key] = "Use at most {count} characters.";
    }
  }

  switch (type) {
    case "url": {
      const raw = val("url");
      if (!raw) return result(null, {}, true);
      const url = normalizeUrl(raw);
      if (!url) errors.url = "Enter a valid web address, e.g. example.com/page.";
      return result(url, errors);
    }

    case "text": {
      const text = v.text ?? "";
      if (!text.trim()) return result(null, {}, true);
      return result(text, errors);
    }

    case "wifi": {
      const ssid = v.ssid ?? "";
      const security = val("security") || "WPA";
      const password = v.password ?? "";
      if (!ssid.trim()) return result(null, {}, true);
      // The standard counts bytes, and only plain letters have one each.
      if (new TextEncoder().encode(ssid).length > 32) errors.ssid = "Too long for a network name: 32 plain letters fit, fewer with accents or in other scripts.";
      if (security !== "nopass") {
        if (!password) errors.password = "Password is required for secured networks.";
        // 64 hexadecimal digits are the key itself instead of a password.
        else if (security === "WPA" && (password.length < 8 || password.length > 63) && !/^[\da-f]{64}$/i.test(password))
          errors.password = "WPA passwords are 8–63 characters.";
        else if (security === "WEP" && ![5, 10, 13, 16, 26, 29, 32, 58].includes(password.length))
          errors.password = "WEP keys are usually 5, 13 (text) or 10, 26 (hex) characters.";
      }
      const hidden = v.hidden === "true";
      const parts = [`T:${security}`, `S:${escapeWifi(ssid)}`];
      if (security !== "nopass") parts.push(`P:${escapeWifi(password)}`);
      if (hidden) parts.push("H:true");
      return result(`WIFI:${parts.join(";")};;`, errors);
    }

    case "email": {
      const to = val("to");
      if (!to) return result(null, {}, true);
      if (!isValidEmail(to)) errors.to = "Enter a valid email address.";
      const q: string[] = [];
      if (val("subject")) q.push(`subject=${encodeURIComponent(val("subject"))}`);
      if (v.body?.trim()) q.push(`body=${encodeURIComponent(v.body.replace(/\r?\n/g, "\r\n"))}`);
      // "?" and "&" are allowed in an address, but they would start the subject.
      const address = encodeURIComponent(to).replace(/%40/g, "@").replace(/%2B/g, "+");
      return result(`mailto:${address}${q.length ? `?${q.join("&")}` : ""}`, errors);
    }

    case "phone": {
      const raw = val("phone");
      if (!raw) return result(null, {}, true);
      const phone = normalizePhone(raw);
      if (!phone) errors.phone = "Enter a valid phone number (digits, spaces, +, -, parentheses).";
      return result(`tel:${phone}`, errors);
    }

    case "sms": {
      const raw = val("phone");
      if (!raw) return result(null, {}, true);
      const phone = normalizePhone(raw);
      if (!phone) errors.phone = "Enter a valid phone number.";
      const msg = v.message ?? "";
      return result(msg.trim() ? `SMSTO:${phone}:${msg}` : `SMSTO:${phone}`, errors);
    }

    case "whatsapp": {
      const raw = val("phone");
      if (!raw) return result(null, {}, true);
      const phone = normalizePhone(raw);
      // wa.me wants the international number with no leading zeros: 0044... becomes 44..., and a national
      // number such as 07700... is refused instead of making a dead link.
      const digits = (phone?.replace(/\D/g, "") ?? "").replace(/^00/, "");
      if (!phone || digits.length < 7 || digits.startsWith("0"))
        errors.phone = "Enter a full international number, e.g. +44 7700 900123.";
      const msg = v.message ?? "";
      return result(`https://wa.me/${digits}${msg.trim() ? `?text=${encodeURIComponent(msg)}` : ""}`, errors);
    }

    case "vcard": {
      const first = val("firstName");
      const last = val("lastName");
      const anything = Object.values(v).some((x) => x && x.trim());
      if (!anything) return result(null, {}, true);
      if (!first && !last && !val("org")) errors.firstName = "Add at least a name or company.";
      for (const k of ["mobile", "work"]) {
        if (val(k) && !normalizePhone(val(k))) errors[k] = "Invalid phone number.";
      }
      if (val("email") && !isValidEmail(val("email"))) errors.email = "Invalid email address.";
      let website = "";
      if (val("website")) {
        const u = normalizeUrl(val("website"));
        if (!u) errors.website = "Invalid web address.";
        else website = u;
      }
      const lines = ["BEGIN:VCARD", "VERSION:3.0"];
      lines.push(`N:${escapeText(last)};${escapeText(first)};;;`);
      lines.push(`FN:${escapeText([first, last].filter(Boolean).join(" ") || val("org"))}`);
      if (val("org")) lines.push(`ORG:${escapeText(val("org"))}`);
      if (val("title")) lines.push(`TITLE:${escapeText(val("title"))}`);
      if (val("mobile")) lines.push(`TEL;TYPE=CELL:${normalizePhone(val("mobile")) ?? ""}`);
      if (val("work")) lines.push(`TEL;TYPE=WORK,VOICE:${normalizePhone(val("work")) ?? ""}`);
      if (val("email")) lines.push(`EMAIL;TYPE=INTERNET:${val("email")}`);
      if (website) lines.push(`URL:${website}`);
      if (val("street") || val("city") || val("region") || val("zip") || val("country")) {
        lines.push(
          `ADR;TYPE=WORK:;;${escapeText(val("street"))};${escapeText(val("city"))};${escapeText(
            val("region"),
          )};${escapeText(val("zip"))};${escapeText(val("country"))}`,
        );
      }
      if (v.note?.trim()) lines.push(`NOTE:${escapeText(v.note.trim())}`);
      lines.push("END:VCARD");
      return result(lines.join("\n"), errors);
    }

    case "geo": {
      const latS = val("lat");
      const lngS = val("lng");
      if (!latS && !lngS) return result(null, {}, true);
      const lat = readDegrees(latS, ["N", "S"]);
      const lng = readDegrees(lngS, ["E", "W"]);
      if (lat === null) errors.lat = "Write it as a number, e.g. 48.8584.";
      else if (lat < -90 || lat > 90) errors.lat = "Latitude must be between -90 and 90.";
      if (lng === null) errors.lng = "Write it as a number, e.g. 2.2945.";
      else if (lng < -180 || lng > 180) errors.lng = "Longitude must be between -180 and 180.";
      const coords = `${+(lat ?? 0).toFixed(6)},${+(lng ?? 0).toFixed(6)}`;
      const label = val("label");
      return result(
        label ? `geo:${coords}?q=${coords}(${encodeURIComponent(label)})` : `geo:${coords}`,
        errors,
      );
    }

    case "event": {
      const title = val("title");
      const start = val("start");
      const end = val("end");
      if (!title && !start && !end) return result(null, {}, true);
      if (!title) errors.title = "Give the event a title.";
      const allDay = v.allDay === "true";
      let dtStart: string | null = null;
      let dtEnd: string | null = null;
      if (!start) errors.start = "Pick a start date and time.";
      if (!end) errors.end = "Pick an end date and time.";
      if (start && end) {
        if (allDay) {
          dtStart = toIcsDate(start);
          dtEnd = toIcsDate(end, 1); // DTEND is exclusive for all-day events
        } else {
          dtStart = toIcsUtc(start);
          dtEnd = toIcsUtc(end);
        }
        if (!dtStart) errors.start = "Invalid start date.";
        if (!dtEnd) errors.end = "Invalid end date.";
        // An all-day event has no times: compare the days only.
        if (dtStart && dtEnd && (allDay ? (toIcsDate(end) ?? "") < dtStart : dtEnd < dtStart))
          errors.end = "The event must end after it starts.";
      }
      const lines = ["BEGIN:VEVENT", `SUMMARY:${escapeText(title)}`];
      if (allDay) {
        lines.push(`DTSTART;VALUE=DATE:${dtStart}`, `DTEND;VALUE=DATE:${dtEnd}`);
      } else {
        lines.push(`DTSTART:${dtStart}`, `DTEND:${dtEnd}`);
      }
      if (val("location")) lines.push(`LOCATION:${escapeText(val("location"))}`);
      if (v.description?.trim()) lines.push(`DESCRIPTION:${escapeText(v.description.trim())}`);
      lines.push("END:VEVENT");
      return result(lines.join("\n"), errors);
    }
  }
}

/** Match the name input's UTF-16 limit without leaving half a character. */
export function fitDesignName(name: string, limit = 80): string {
  return name.slice(0, limit).replace(/[\uD800-\uDBFF]$/, "");
}

/** Translate only the built-in label, never the contact, URL, SSID or message. */
export function summarizeContent(
  type: ContentType,
  v: ContentValues,
  translate: (label: string) => string = (label) => label,
): string {
  const label = translate(CONTENT_TYPE_MAP[type].label);
  switch (type) {
    case "url":
      return v.url || label;
    case "text":
      return fitDesignName(v.text || label);
    case "wifi":
      return v.ssid ? `${label}: ${v.ssid}` : label;
    case "email":
      return v.to || label;
    case "phone":
      return v.phone || label;
    case "sms":
    case "whatsapp":
      return v.phone ? `${label}: ${v.phone}` : label;
    case "vcard":
      return [v.firstName, v.lastName].filter(Boolean).join(" ") || v.org || label;
    case "geo":
      return v.label || (v.lat && v.lng ? `${v.lat}, ${v.lng}` : label);
    case "event":
      return v.title || label;
  }
}
