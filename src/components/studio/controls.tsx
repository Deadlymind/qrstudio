"use client";

import { useId, useState } from "react";
import { useLocale } from "@/use-locale";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Fill, FillMode } from "@/lib/qr/design";

/* ----------------------------- Section ------------------------------ */

export function ControlGroup({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex items-end justify-between gap-3">
        <div>
          <h3 className="font-sans text-sm font-semibold tracking-tight">{title}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

/* ---------------------------- ColorField ---------------------------- */

const HEX_RE = /^#([0-9a-f]{6})$/i;

export function ColorField({
  label,
  value,
  onChange,
  className,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  className?: string;
}) {
  const id = useId();
  useLocale();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;
  const invalid = draft !== null && !HEX_RE.test(draft);

  return (
    <div className={cn("space-y-1.5", className)}>
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <div
        className={cn(
          "flex h-9 items-center gap-2 rounded-lg border border-input bg-background pr-1 pl-1 transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/30 dark:bg-input/30",
          invalid && "border-destructive",
        )}
      >
        <span className="relative size-7 shrink-0 overflow-hidden rounded-md ring-1 ring-foreground/10">
          <span className="absolute inset-0" style={{ background: value }} />
          <input
            type="color"
            translate="no"
            aria-label={t(/color$/i.test(label) ? `${label} picker` : `${label} color picker`)}
            value={HEX_RE.test(value) ? value : "#000000"}
            onChange={(e) => {
              setDraft(null);
              onChange(e.target.value);
            }}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </span>
        <input
          id={id}
          dir="ltr"
          translate="no"
          value={shown}
          spellCheck={false}
          maxLength={7}
          aria-invalid={invalid}
          onChange={(e) => {
            let v = e.target.value.trim();
            if (!v.startsWith("#")) v = `#${v}`;
            setDraft(v);
            if (HEX_RE.test(v)) onChange(v.toLowerCase());
          }}
          onBlur={() => setDraft(null)}
          className="h-full w-full min-w-0 bg-transparent font-mono text-xs uppercase outline-none"
        />
      </div>
    </div>
  );
}

/* ---------------------------- FillEditor ---------------------------- */

const MODES: { value: FillMode; label: string }[] = [
  { value: "solid", label: "Solid" },
  { value: "linear", label: "Linear" },
  { value: "radial", label: "Radial" },
];

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  className,
  size = "sm",
}: {
  value: T;
  options: { value: T; label: React.ReactNode; title?: string }[];
  onChange: (v: T) => void;
  ariaLabel: string;
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("inline-flex w-full rounded-lg bg-muted p-0.5", className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={o.title}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex-1 rounded-md px-2 font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
              size === "sm" ? "min-h-7 text-xs" : "min-h-8 text-sm",
              active
                ? "bg-background text-foreground shadow-sm ring-1 ring-foreground/5 dark:bg-card"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function FillEditor({
  fill,
  onChange,
  labels = ["Color", "Second color"],
}: {
  fill: Fill;
  onChange: (f: Fill) => void;
  labels?: [string, string];
}) {
  return (
    <div className="space-y-3">
      <Segmented
        ariaLabel="Fill type"
        value={fill.mode}
        options={MODES}
        onChange={(mode) => onChange({ ...fill, mode })}
      />
      <div className="grid grid-cols-2 gap-3">
        <ColorField
          label={fill.mode === "solid" ? labels[0] : "Start"}
          value={fill.color}
          onChange={(color) => onChange({ ...fill, color })}
          className={fill.mode === "solid" ? "col-span-2" : undefined}
        />
        {fill.mode !== "solid" && (
          <ColorField label="End" value={fill.color2} onChange={(color2) => onChange({ ...fill, color2 })} />
        )}
      </div>
      {fill.mode === "linear" && (
        <SliderField
          label="Angle"
          value={fill.rotation}
          min={0}
          max={360}
          step={15}
          format={(v, lang) => `${v.toLocaleString(lang)}°`}
          onChange={(rotation) => onChange({ ...fill, rotation })}
        />
      )}
    </div>
  );
}

/* ---------------------------- SliderField --------------------------- */

export function SliderField({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format = (v) => String(v),
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number, lang: string) => string;
  hint?: string;
}) {
  const lang = useLocale();
  const formatted = format(value, lang);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span translate="no" className="rounded bg-muted px-1.5 py-0.5 font-mono tabular-nums">{formatted}</span>
      </div>
      <Slider
        translate="no"
        locale={lang}
        aria-label={t(label)}
        aria-valuetext={formatted}
        value={value}
        min={min}
        max={max}
        step={step}
        onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
      />
      {hint && <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

/* ---------------------------- SwitchRow ----------------------------- */

export function SwitchRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4 rounded-lg border bg-background/60 px-3 py-2.5 dark:bg-input/10">
      <div className="space-y-0.5">
        <Label htmlFor={id} className="text-sm font-medium">
          {label}
        </Label>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <Switch id={id} checked={checked} onCheckedChange={(v) => onChange(Boolean(v))} className="mt-0.5" />
    </div>
  );
}

/* ---------------------------- OptionTiles --------------------------- */

export function OptionTiles<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  render,
  columns = 6,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  ariaLabel: string;
  render: (v: T) => React.ReactNode;
  columns?: 3 | 6;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn("grid gap-2", columns === 6 ? "grid-cols-3 sm:grid-cols-6" : "grid-cols-3")}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "group flex flex-col items-center gap-1.5 rounded-xl border bg-background p-2 text-[11px] font-medium transition-all outline-none hover:border-primary/40 focus-visible:ring-3 focus-visible:ring-ring/40 dark:bg-input/10",
              active
                ? "border-primary text-foreground ring-2 ring-primary/20"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <span className="flex size-10 items-center justify-center text-foreground">{render(o.value)}</span>
            <span className="max-w-full wrap-anywhere text-center">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}
