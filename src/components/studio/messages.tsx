"use client";

import { t } from "@/i18n";
import { useLocale } from "@/use-locale";

type Values = Record<string, string | number>;

// Toasts live in a separate React tree and can outlast a language switch.
function Message({ text, values }: { text: string; values?: Values }) {
  const lang = useLocale();
  const formatted = values && Object.fromEntries(
    Object.entries(values).map(([key, value]) => {
      if (typeof value !== "number") return [key, value];
      const digits = key === "contrast" || key === "pixels" ? 1 : 0;
      return [key, value.toLocaleString(lang, {
        useGrouping: false,
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      })];
    }),
  );
  return <span translate="no">{t(text, formatted)}</span>;
}

export function message(text: string, values?: Values) {
  return <Message text={text} values={values} />;
}

// Keep the complete sentence in the dictionary so word order and spacing
// around the emphasized words follow the selected language.
export function EmphasizedMessage({
  text,
  phrase,
  gradient = false,
}: {
  text: string;
  phrase: string;
  gradient?: boolean;
}) {
  useLocale();
  const sentence = t(text);
  const focus = t(phrase);
  const offset = sentence.indexOf(focus);
  if (offset < 0) return <span translate="no">{sentence}</span>;
  return (
    <span translate="no">
      {sentence.slice(0, offset)}
      {gradient ? <span className="text-gradient-brand">{focus}</span> : <strong>{focus}</strong>}
      {sentence.slice(offset + focus.length)}
    </span>
  );
}

// A design name can be a user's message, SSID or address. Translate only
// the surrounding words and keep the name isolated in mixed-direction text.
export function NamedMessage({ text, name }: { text: string; name: string }) {
  useLocale();
  const [before, after] = t(text).split("{name}");
  return (
    <span translate="no">
      {before}<bdi>{name}</bdi>{after}
    </span>
  );
}

// Browser and library error messages are opaque and may include user input.
// Present the known application errors, otherwise use an operation-specific message.
const knownErrors = new Set([
  "Browser storage is full. Delete some saved designs or use a smaller logo.",
  "Could not render the QR code.",
  "Could not load image",
  "Canvas is not supported",
]);

export function errorMessage(error: unknown, fallback: string) {
  const text = error instanceof Error ? error.message : error;
  return message(typeof text === "string" && knownErrors.has(text) ? text : fallback);
}
