"use client";
import { CalendarDays, Contact, Eye, EyeOff, Globe, LocateFixed, Mail, MapPin, MessageCircle, MessageSquare, Phone, ScanLine, Text, Wifi, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";
import { t } from "@/i18n";
import { toast } from "@/kit";
import { Choices, Tick } from "@/parts/controls";
import { CONTENT_TYPE_MAP, CONTENT_TYPES, problemOf, type ContentType, type FieldDef } from "@/qr/content";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { ZoneNote } from "./zone-note";

const kindIcons: Record<ContentType, LucideIcon> = {
  url: Globe,
  text: Text,
  wifi: Wifi,
  email: Mail,
  phone: Phone,
  sms: MessageSquare,
  whatsapp: MessageCircle,
  vcard: Contact,
  geo: MapPin,
  event: CalendarDays,
};

const kinds = CONTENT_TYPES.map(({ id, label }) => {
  const Icon = kindIcons[id];
  return { value: id, label, art: <Icon size={20} strokeWidth={2.25} aria-hidden /> };
});

/** The ten kinds of content and the fields of the chosen one. */
export function ContentPanel() {
  useLocale();
  const { doc, edit, shown, pickCode } = useDesk();
  const { type, contents } = doc;
  const values = contents[type];
  const { result } = shown;
  const change = (key: string, value: string) =>
    edit((now) => ({ ...now, contents: { ...now.contents, [now.type]: { ...now.contents[now.type], [key]: value } } }), `${type}.${key}`);
  const allDay = type === "event" && values.allDay === "true";
  // An open network has no password to ask for.
  const fields = CONTENT_TYPE_MAP[type].fields.filter(({ key }) => !(type === "wifi" && key === "password" && values.security === "nopass"));

  return (
    <section className="panel content" aria-labelledby="content-title">
      <h2 id="content-title">What should it open?</h2>
      <Choices legend="QR code type" quiet look="kinds" value={type} options={kinds} onChange={(next) => edit((now) => ({ ...now, type: next }))} />
      <div className="fields">
        {fields.map((field) => (
          <Field key={`${type}.${field.key}`} field={field} value={values[field.key] ?? ""} error={result.empty ? undefined : problemOf(type, result, t, field.key)} allDay={allDay} onChange={(value) => change(field.key, value)} />
        ))}
      </div>
      {type === "geo" ? <Here /> : null}
      {type === "event" && !allDay ? <ZoneNote /> : null}
      <button type="button" className="btn-line read-code" onClick={pickCode}>
        <ScanLine size={20} strokeWidth={2.25} aria-hidden />
        Read a code from a picture
      </button>
    </section>
  );
}

function Field({ field, value, error: wrong, allDay, onChange }: { field: FieldDef; value: string; error?: string; allDay: boolean; onChange: (value: string) => void }) {
  const id = useId();
  const [shown, setShown] = useState(false);
  // Nobody is told off for a field they have not come to yet, or are still writing in for the first time.
  const [left, setLeft] = useState(!!value);
  const error = left ? wrong : undefined;
  const { kind, label, hint, placeholder, required, options, maxLength, half } = field;
  if (kind === "checkbox") return <Tick label={label} checked={value === "true"} onChange={(checked) => onChange(String(checked))} />;
  const described = [error ? `${id}-error` : "", hint ? `${id}-hint` : ""].filter(Boolean).join(" ") || undefined;
  const common = { id, "aria-invalid": error ? true : undefined, "aria-describedby": described, "aria-required": required || undefined } as const;
  const days = allDay && kind === "datetime-local";
  return (
    <div className={half ? (kind === "number" ? "field field-short" : "field field-half") : "field"} onBlur={() => setLeft(true)}>
      <label htmlFor={id}>{label}</label>
      {kind === "textarea" ? (
        <textarea {...common} rows={field.key === "text" ? 5 : 3} value={value} placeholder={placeholder} maxLength={maxLength} dir="auto" onChange={(event) => onChange(event.currentTarget.value)} />
      ) : kind === "select" ? (
        <select {...common} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
          {options?.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      ) : (
        <span className="field-row">
          <input
            {...common}
            // A web address without https:// is fine here, which the browser's own check would refuse.
            type={days ? "date" : kind === "password" ? (shown ? "text" : "password") : kind === "url" || kind === "number" ? "text" : kind}
            inputMode={kind === "url" ? "url" : undefined}
            value={days ? value.slice(0, 10) : value}
            placeholder={placeholder}
            translate={kind === "url" ? "no" : undefined}
            maxLength={maxLength}
            dir={kind === "text" ? "auto" : undefined}
            data-ltr={kind === "text" ? undefined : ""}
            autoComplete="off"
            autoCapitalize={kind === "text" ? undefined : "off"}
            spellCheck={kind === "text" ? undefined : false}
            onChange={(event) => {
              const next = event.currentTarget.value;
              onChange(days && next ? `${next}T00:00` : kind === "number" ? next.replace(",", ".") : next);
            }}
          />
          {kind === "password" ? (
            <button type="button" className="icon-button" aria-pressed={shown} aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)}>
              {shown ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
            </button>
          ) : null}
        </span>
      )}
      {error ? (
        <p className="error" id={`${id}-error`} data-user-content="">
          {error}
        </p>
      ) : null}
      {hint ? (
        <p className="note" id={`${id}-hint`}>
          {hint}
        </p>
      ) : null}
      {maxLength && value.length > maxLength * 0.8 ? (
        <p className="note" data-user-content="" dir="ltr">
          {value.length} / {maxLength}
        </p>
      ) : null}
    </div>
  );
}

/** Fills in where this device is. */
function Here() {
  useLocale();
  const { edit } = useDesk();
  const [asking, setAsking] = useState(false);
  const locate = () => {
    if (!navigator.geolocation) return void toast.error(t("Location is not available in this browser."));
    setAsking(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setAsking(false);
        edit((now) => ({ ...now, contents: { ...now.contents, geo: { ...now.contents.geo, lat: coords.latitude.toFixed(6), lng: coords.longitude.toFixed(6) } } }));
      },
      () => {
        setAsking(false);
        toast.error(t("Couldn't get your location. Check browser permissions."));
      },
      { enableHighAccuracy: true, timeout: 12_000 },
    );
  };
  return (
    <div className="here">
      <button type="button" className="btn-line" onClick={locate} disabled={asking}>
        <LocateFixed size={20} strokeWidth={2.25} aria-hidden />
        {asking ? "Asking for the location…" : "Use my current location"}
      </button>
      <p className="note">Your location is read by your browser only and never leaves this device.</p>
    </div>
  );
}
