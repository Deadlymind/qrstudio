"use client";
import { useSyncExternalStore } from "react";
import { locale, t } from "@/i18n";
import { useLocale } from "@/use-locale";

/** What people here call their time, in the language of the page. */
function zoneName(): string {
  const name = (timeZoneName: "long" | "longGeneric") => new Intl.DateTimeFormat(locale(), { timeZoneName }).formatToParts(new Date()).find(({ type }) => type === "timeZoneName")?.value ?? "";
  try {
    return name("longGeneric");
  } catch {
    return name("long");
  }
}
const never = () => () => undefined;

/** An event in a code is a moment, not a place: a phone in another time zone shows another hour. */
export function ZoneNote() {
  useLocale();
  // Where the visitor is, only their browser knows, so this comes after the page itself.
  const zone = useSyncExternalStore(never, zoneName, () => "");
  return zone ? (
    <p className="note" data-user-content="">
      {t("Times are in {zone}. Phones elsewhere show the event in their own time.", { zone })}
    </p>
  ) : null;
}
