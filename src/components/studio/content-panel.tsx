"use client";

import { useState } from "react";
import { Eye, EyeOff, LocateFixed } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  CONTENT_TYPE_MAP,
  CONTENT_TYPES,
  type ContentType,
  type ContentValues,
  type FieldDef,
} from "@/lib/qr/content";
import { CONTENT_ICONS } from "@/lib/qr/icons";


export function ContentTypePicker({
  value,
  onChange,
}: {
  value: ContentType;
  onChange: (t: ContentType) => void;
}) {
  return (
    // A column is never narrower than its longest label ("WhatsApp"), so on a
    // narrow phone that column takes room from the others instead of the word
    // running over its button. Below 345px the labels are a size smaller.
    <div
      role="radiogroup"
      aria-label="QR code type"
      className="grid grid-cols-[repeat(5,minmax(min-content,1fr))] gap-2 max-[375px]:gap-1"
    >
      {CONTENT_TYPES.map((t) => {
        const Icon = CONTENT_ICONS[t.id];
        const active = t.id === value;
        return (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={t.description}
            onClick={() => onChange(t.id)}
            className={cn(
              "flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2.5 text-[11px] font-medium transition-all outline-none focus-visible:ring-3 focus-visible:ring-ring/40 max-[345px]:px-0.5 max-[345px]:text-[10px] sm:text-xs",
              active
                ? "border-primary bg-primary text-primary-foreground shadow-md shadow-primary/20"
                : "bg-background text-muted-foreground hover:border-primary/40 hover:text-foreground dark:bg-input/10",
            )}
          >
            <Icon className="size-4.5" />
            <span className="truncate">{t.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ContentForm({
  type,
  values,
  errors,
  onChange,
}: {
  type: ContentType;
  values: ContentValues;
  errors: Record<string, string>;
  onChange: (values: ContentValues) => void;
}) {
  const def = CONTENT_TYPE_MAP[type];
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const set = (key: string, v: string) => onChange({ ...values, [key]: v });

  // Password fields are meaningless for open networks.
  const visible = def.fields.filter((f) => !(type === "wifi" && f.key === "password" && values.security === "nopass"));

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4">
      {visible.map((f) => {
        const showError = Boolean(errors[f.key]) && (touched[f.key] || Boolean(values[f.key]));
        return (
          <div key={f.key} className={cn(f.half ? "col-span-2 sm:col-span-1" : "col-span-2")}>
            <Field
              field={f}
              value={values[f.key] ?? ""}
              error={showError ? errors[f.key] : undefined}
              onChange={(v) => set(f.key, v)}
              onBlur={() => setTouched((t) => ({ ...t, [f.key]: true }))}
            />
          </div>
        );
      })}
      {type === "geo" && (
        <div className="col-span-2 -mt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (!("geolocation" in navigator)) {
                toast.error("Location is not available in this browser.");
                return;
              }
              navigator.geolocation.getCurrentPosition(
                (pos) =>
                  onChange({
                    ...values,
                    lat: pos.coords.latitude.toFixed(6),
                    lng: pos.coords.longitude.toFixed(6),
                  }),
                () => toast.error("Couldn't get your location. Check browser permissions."),
                { enableHighAccuracy: true, timeout: 10000 },
              );
            }}
          >
            <LocateFixed /> Use my current location
          </Button>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            Your location is read by your browser only and never leaves this device.
          </p>
        </div>
      )}
    </div>
  );
}

function Field({
  field: f,
  value,
  error,
  onChange,
  onBlur,
}: {
  field: FieldDef;
  value: string;
  error?: string;
  onChange: (v: string) => void;
  onBlur: () => void;
}) {
  const id = `field-${f.key}`;
  const [reveal, setReveal] = useState(false);
  const describedBy = error ? `${id}-error` : f.hint ? `${id}-hint` : undefined;

  if (f.kind === "checkbox") {
    return (
      <div className="flex items-center gap-2.5">
        <Switch id={id} checked={value === "true"} onCheckedChange={(c) => onChange(c ? "true" : "false")} />
        <Label htmlFor={id} className="text-sm">
          {f.label}
        </Label>
      </div>
    );
  }

  const label = (
    <Label htmlFor={id} className="mb-1.5 text-xs font-medium">
      {f.label}
      {f.required && <span className="text-primary">*</span>}
    </Label>
  );

  let control: React.ReactNode;
  if (f.kind === "select") {
    control = (
      <Select
        value={value || f.options?.[0]?.value}
        onValueChange={(v) => v && onChange(String(v))}
        items={f.options}
      >
        <SelectTrigger id={id} className="h-9 w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {f.options?.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  } else if (f.kind === "textarea") {
    control = (
      <div className="relative">
        <Textarea
          id={id}
          value={value}
          placeholder={f.placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          rows={f.key === "text" ? 5 : 3}
          className="resize-y"
        />
        {f.maxLength && (
          <span
            className={cn(
              "pointer-events-none absolute right-2 bottom-1.5 font-mono text-[10px] text-muted-foreground",
              value.length > f.maxLength && "text-destructive",
            )}
          >
            {value.length}/{f.maxLength}
          </span>
        )}
      </div>
    );
  } else {
    const inputType =
      f.kind === "password" ? (reveal ? "text" : "password") : f.kind === "url" ? "text" : f.kind;
    control = (
      <div className="relative">
        <Input
          id={id}
          type={inputType}
          inputMode={f.kind === "url" ? "url" : f.kind === "number" ? "decimal" : undefined}
          step={f.kind === "number" ? "any" : undefined}
          autoComplete={f.kind === "password" ? "off" : undefined}
          value={value}
          placeholder={f.placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          className={cn("h-9", f.kind === "password" && "pr-9")}
        />
        {f.kind === "password" && (
          <button
            type="button"
            onClick={() => setReveal((r) => !r)}
            aria-label={reveal ? "Hide password" : "Show password"}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
          >
            {reveal ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        )}
      </div>
    );
  }

  return (
    <div>
      {label}
      {control}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-destructive">
          {error}
        </p>
      ) : f.hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-[11px] text-muted-foreground">
          {f.hint}
        </p>
      ) : null}
    </div>
  );
}
