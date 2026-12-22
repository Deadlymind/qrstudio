"use client";
import { useId, useState, type CSSProperties, type ReactNode } from "react";
import { t } from "@/i18n";
import { fullHex, isHex } from "@/qr/colour";
import { useLocale } from "@/use-locale";
import { longestWord } from "./girth";
import "./controls.css";

/** Everything a visitor sets. Built on the browser's own fields, so keys, focus and screen readers work as people expect. */

export type Option<T extends string> = { value: T; label: string; art?: ReactNode; /** Names and samples that must not be translated. */ asIs?: boolean };

/** One of several. The arrow keys move through them. */
export function Choices<T extends string>({
  legend,
  quiet = false,
  value,
  options,
  onChange,
  look = "cells",
  describedBy,
}: {
  legend: string;
  /** Hides the legend from the eye when a heading says the same. */
  quiet?: boolean;
  value: T | null;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  look?: "cells" | "tiles" | "swatches" | "kinds" | "sheets";
  describedBy?: string;
}) {
  useLocale();
  const name = useId();
  // How many tiles stand in a row depends on the longest word below them, in the visitor's language.
  const room = look === "tiles" ? ({ "--word": `${longestWord(options.map((option) => t(option.label)))}px` } as CSSProperties) : undefined;
  return (
    <fieldset className={`choices choices-${look}`} style={room} aria-describedby={describedBy}>
      <legend className={quiet ? "unseen" : undefined}>{legend}</legend>
      <div className="choices-row">
        {options.map((option) => (
          <label key={option.value} className="choice" title={look === "swatches" ? option.label : undefined}>
            <input type="radio" name={name} value={option.value} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.art}
            <span className={look === "swatches" ? "unseen" : undefined} translate={option.asIs ? "no" : undefined}>
              {option.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const tidy = (value: number) => String(Math.round(value * 1000) / 1000);
/** How many figures wide a number is; a point takes less than half of one. */
const digits = (text: string) => text.length - (/[.,]/.test(text) ? 0.55 : 0);

/** A number that can be typed freely. Half-typed and impossible values wait until the field is left. */
export function NumberField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  id,
  describedBy,
}: {
  label?: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  id?: string;
  describedBy?: string;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const shown = typed ?? tidy(value);
  const read = (text: string) => Number.parseFloat(text.replace(",", "."));
  return (
    <input
      id={id}
      className="number"
      type="number"
      inputMode="decimal"
      aria-label={label}
      aria-describedby={describedBy}
      min={min}
      max={max}
      step={step}
      value={shown}
      style={{ "--digits": digits(shown) } as CSSProperties}
      onChange={(event) => {
        const text = event.currentTarget.value;
        setTyped(text);
        const next = read(text);
        if (next >= min && next <= max) onChange(next);
      }}
      onBlur={() => {
        const next = typed === null ? Number.NaN : read(typed);
        if (Number.isFinite(next) && (next < min || next > max)) onChange(Math.min(max, Math.max(min, next)));
        setTyped(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.currentTarget.blur();
      }}
    />
  );
}

export function Slide({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  note,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  note?: ReactNode;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <div className="slide">
      <label htmlFor={id}>{label}</label>
      <span className="slide-value">
        <NumberField label={label} value={value} min={min} max={max} step={step} onChange={onChange} />
        {unit ? <span translate="no">{unit}</span> : null}
      </span>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))} />
      {note ? <p className="note">{note}</p> : null}
    </div>
  );
}

export function Tick({ label, checked, onChange, note }: { label: string; checked: boolean; onChange: (checked: boolean) => void; note?: string }) {
  const id = useId();
  return (
    <div className="tick">
      <input id={id} type="checkbox" checked={checked} onChange={(event) => onChange(event.currentTarget.checked)} aria-describedby={note ? `${id}-note` : undefined} />
      <label htmlFor={id}>{label}</label>
      {note ? (
        <p className="note" id={`${id}-note`}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

/** The browser's colour picker, and the same colour to type or paste. */
export function ColourField({ label, quiet = false, value, onChange }: { label: string; /** Hides the label from the eye when what stands beside it says the same. */ quiet?: boolean; value: string; onChange: (colour: string) => void }) {
  const id = useId();
  const [typed, setTyped] = useState<string | null>(null);
  const wrong = typed !== null && typed.trim() !== "" && !isHex(typed);
  return (
    <div className="colour">
      <label id={`${id}-name`} htmlFor={id} className={quiet ? "unseen" : undefined}>
        {label}
      </label>
      <span className="colour-row">
        <input type="color" aria-labelledby={`${id}-name ${id}-pick`} value={fullHex(value)} onChange={(event) => onChange(event.currentTarget.value)} />
        <span className="unseen" id={`${id}-pick`}>
          Pick a colour
        </span>
        <input
          id={id}
          type="text"
          value={typed ?? value}
          maxLength={7}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          aria-invalid={wrong}
          data-ltr=""
          onFocus={(event) => event.currentTarget.select()}
          onChange={(event) => {
            const text = event.currentTarget.value;
            setTyped(text);
            // Three digits may still become six; they count once the field is left.
            if (isHex(text) && text.replace("#", "").length === 6) onChange(fullHex(text));
          }}
          onBlur={() => {
            if (typed !== null && isHex(typed)) onChange(fullHex(typed));
            setTyped(null);
          }}
        />
      </span>
    </div>
  );
}
