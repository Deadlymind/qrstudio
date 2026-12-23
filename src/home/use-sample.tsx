"use client";
import { t } from "@/i18n";
import { toast } from "@/kit";
import type { ContentType, ContentValues } from "@/qr/content";
import { sampleOf } from "@/qr/samples";
import { useDesk } from "@/studio/desk";
import { useLocale } from "@/use-locale";

/** What a person reads in an example comes in their language. Addresses, numbers and names stay as they are. */
const read = new Set(["title", "location", "label", "message", "subject", "text"]);
const inOwnWords = (values: ContentValues): ContentValues => Object.fromEntries(Object.entries(values).map(([key, value]) => [key, read.has(key) ? t(value) : value]));

/** Puts a poster's content into the fields and goes there. */
export function UseSample({ type }: { type: ContentType }) {
  useLocale();
  const { doc, edit, fill, setMode } = useDesk();
  return (
    <button
      type="button"
      className="btn-line"
      aria-describedby={`bill-${type}`}
      onClick={() => {
        fill(type, inOwnWords(sampleOf(type).values));
        setMode("code");
        document.getElementById("studio")?.scrollIntoView({ block: "start" });
        toast.info(t("The example is in the fields. Change it into your own."), { id: "code", action: { label: t("Undo"), onClick: () => edit(() => doc) } });
      }}
    >
      Start with this
    </button>
  );
}
