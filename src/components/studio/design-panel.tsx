"use client";

import { useRef, useState } from "react";
import { ArrowLeftRight, ImagePlus, LayoutTemplate, Palette, Settings2, Shapes, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { plural, t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { message } from "./messages";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CORNER_DOT_TYPES,
  CORNER_SQUARE_TYPES,
  DOT_TYPES,
  ECC_LEVELS,
  type DesignTemplate,
  type MatrixInfo,
  type QRDesign,
} from "@/lib/qr/design";
import { prepareLogo } from "@/lib/qr/render";
import { TemplateGallery } from "./template-gallery";
import { ColorField, ControlGroup, FillEditor, OptionTiles, Segmented, SliderField, SwitchRow } from "./controls";
import { CornerDotIcon, CornerSquareIcon, DotStyleIcon } from "./style-icons";

const QUICK_PALETTES: { fg: string; bg: string; name: string }[] = [
  { fg: "#000000", bg: "#ffffff", name: "Black on white" },
  { fg: "#1e3a8a", bg: "#ffffff", name: "Navy" },
  { fg: "#4338ca", bg: "#eef2ff", name: "Indigo" },
  { fg: "#7e22ce", bg: "#faf5ff", name: "Purple" },
  { fg: "#be123c", bg: "#fff1f2", name: "Rose" },
  { fg: "#c2410c", bg: "#fff7ed", name: "Orange" },
  { fg: "#166534", bg: "#f0fdf4", name: "Green" },
  { fg: "#0f766e", bg: "#f0fdfa", name: "Teal" },
  { fg: "#3f3f46", bg: "#fafafa", name: "Graphite" },
];

const ACCEPTED = ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "image/gif"];
const MAX_LOGO_BYTES = 5 * 1024 * 1024;

const moduleCount = (value: number, lang: string) =>
  plural(value, "{count} module", "{count} modules").replace(String(value), value.toLocaleString(lang));

export function DesignPanel({
  design,
  onChange,
  onApplyTemplate,
  matrix,
  payloadBytes,
}: {
  design: QRDesign;
  onChange: (patch: Partial<QRDesign>) => void;
  onApplyTemplate: (t: DesignTemplate) => void;
  matrix: MatrixInfo | null;
  payloadBytes: number;
}) {
  const lang = useLocale();
  const [tab, setTab] = useState<string>("templates");
  const tabs = [
    { id: "templates", label: "Templates", icon: LayoutTemplate },
    { id: "pattern", label: "Pattern", icon: Shapes },
    { id: "colors", label: "Colors", icon: Palette },
    { id: "logo", label: "Logo", icon: ImagePlus },
    { id: "advanced", label: "Advanced", icon: Settings2 },
  ];

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(String(v))} className="gap-0">
      {/* The shared tab list is 32px tall when horizontal, and that rule wins
          over a plain h-auto, so the bar was shorter than these two-line tabs.
          A column is never narrower than its label, as in the type picker. */}
      <TabsList className="grid h-auto w-full grid-cols-[repeat(5,minmax(min-content,1fr))] rounded-xl p-1 group-data-horizontal/tabs:h-auto!">
        {tabs.map(({ id, label, icon: Icon }) => (
          <TabsTrigger
            key={id}
            value={id}
            className="flex h-auto min-w-0 flex-col gap-1 rounded-lg py-1.5 text-[11px] whitespace-normal max-[375px]:px-0.5 max-[345px]:text-[10px] sm:flex-row sm:text-xs"
          >
            <Icon className="size-4" />
            <span className="min-w-0 wrap-anywhere">{label}</span>
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="templates" className="pt-5">
        <TemplateGallery design={design} onApply={onApplyTemplate} />
        <p className="mt-3 text-xs text-muted-foreground">
          Templates change colors and shapes only — your content, logo and size stay as they are.
        </p>
      </TabsContent>

      <TabsContent value="pattern" className="space-y-6 pt-5">
        <ControlGroup title="Data pattern" description="The shape of each module.">
          <OptionTiles
            ariaLabel="Dot style"
            value={design.dotsType}
            options={DOT_TYPES}
            onChange={(dotsType) => onChange({ dotsType })}
            render={(t) => <DotStyleIcon type={t} />}
          />
        </ControlGroup>
        <ControlGroup title="Corner frames" description="The three large finder squares.">
          <OptionTiles
            ariaLabel="Corner frame style"
            value={design.cornersSquareType}
            options={CORNER_SQUARE_TYPES}
            onChange={(cornersSquareType) => onChange({ cornersSquareType })}
            render={(t) => <CornerSquareIcon type={t} />}
          />
        </ControlGroup>
        <ControlGroup title="Corner centers" description="The dot inside each finder.">
          <OptionTiles
            ariaLabel="Corner center style"
            value={design.cornersDotType}
            options={CORNER_DOT_TYPES}
            onChange={(cornersDotType) => onChange({ cornersDotType })}
            render={(t) => <CornerDotIcon type={t} />}
          />
        </ControlGroup>
      </TabsContent>

      <TabsContent value="colors" className="space-y-6 pt-5">
        <ControlGroup title="Quick palettes">
          <div className="flex flex-wrap gap-2">
            {QUICK_PALETTES.map((p) => (
              <button
                key={p.name}
                type="button"
                translate="no"
                title={t(p.name)}
                aria-label={t(`Apply ${p.name} palette`)}
                onClick={() =>
                  onChange({
                    dotsFill: { ...design.dotsFill, mode: "solid", color: p.fg },
                    cornersMatchDots: true,
                    background: { ...design.background, mode: "solid", color: p.bg },
                    transparentBackground: false,
                  })
                }
                className="flex size-9 items-center justify-center rounded-full ring-1 ring-foreground/10 transition-transform hover:scale-110"
                style={{ background: p.bg }}
              >
                <span className="size-4 rounded-full" style={{ background: p.fg }} />
              </button>
            ))}
          </div>
        </ControlGroup>

        <ControlGroup
          title="Foreground"
          action={
            <Button
              variant="ghost"
              size="xs"
              onClick={() =>
                onChange({
                  dotsFill: { ...design.dotsFill, mode: "solid", color: design.background.color },
                  background: { ...design.background, mode: "solid", color: design.dotsFill.color },
                  cornersMatchDots: true,
                })
              }
            >
              <ArrowLeftRight /> Swap
            </Button>
          }
        >
          <FillEditor
            fill={design.dotsFill}
            onChange={(dotsFill) => onChange({ dotsFill })}
            labels={["Dot color", "Second color"]}
          />
        </ControlGroup>

        <ControlGroup title="Corner colors">
          <SwitchRow
            label="Match the pattern"
            description="Use the foreground color for the finder corners."
            checked={design.cornersMatchDots}
            onChange={(cornersMatchDots) =>
              onChange(
                cornersMatchDots
                  ? { cornersMatchDots }
                  : {
                      cornersMatchDots,
                      cornersSquareColor: design.dotsFill.color,
                      cornersDotColor: design.dotsFill.color,
                    },
              )
            }
          />
          {!design.cornersMatchDots && (
            <div className="grid grid-cols-2 gap-3">
              <ColorField
                label="Frame"
                value={design.cornersSquareColor}
                onChange={(cornersSquareColor) => onChange({ cornersSquareColor })}
              />
              <ColorField
                label="Center"
                value={design.cornersDotColor}
                onChange={(cornersDotColor) => onChange({ cornersDotColor })}
              />
            </div>
          )}
        </ControlGroup>

        <ControlGroup title="Background">
          <SwitchRow
            label="Transparent background"
            description="PNG, SVG & WebP keep transparency. JPEG falls back to white."
            checked={design.transparentBackground}
            onChange={(transparentBackground) => onChange({ transparentBackground })}
          />
          {!design.transparentBackground && (
            <FillEditor
              fill={design.background}
              onChange={(background) => onChange({ background })}
              labels={["Background", "Second color"]}
            />
          )}
        </ControlGroup>
      </TabsContent>

      <TabsContent value="logo" className="space-y-6 pt-5">
        <LogoUploader design={design} onChange={onChange} payloadBytes={payloadBytes} />
      </TabsContent>

      <TabsContent value="advanced" className="space-y-6 pt-5">
        <ControlGroup
          title="Error correction"
          description="Higher levels survive damage and logos, but make the code denser."
        >
          <Segmented
            ariaLabel="Error correction level"
            size="md"
            value={design.errorCorrection}
            onChange={(errorCorrection) => onChange({ errorCorrection })}
            options={ECC_LEVELS.map((l) => ({
              value: l.value,
              title: `${l.label}: recovers ~${Math.round(l.recovery * 100)}% damage`,
              label: (
                <span className="flex flex-col leading-tight">
                  <span>{l.value}</span>
                  <span className="text-[10px] font-normal opacity-70">{l.recovery.toLocaleString(lang, { style: "percent" })}</span>
                </span>
              ),
            }))}
            className="[&_button]:h-11"
          />
        </ControlGroup>

        <ControlGroup title="Quiet zone" description="The empty margin scanners use to find the code.">
          <SliderField
            label="Margin"
            value={design.quietZone}
            min={0}
            max={10}
            onChange={(quietZone) => onChange({ quietZone })}
            format={moduleCount}
            hint="The QR standard recommends 4 modules. Go lower only if the code sits on a plain, light surface."
          />
        </ControlGroup>

        <div className="grid grid-cols-3 gap-2 rounded-xl border bg-muted/40 p-3 text-center">
          <Stat label="Version" value={matrix ? matrix.version.toLocaleString(lang) : "—"} />
          <Stat label="Grid" value={matrix ? `${matrix.moduleCount.toLocaleString(lang)}×${matrix.moduleCount.toLocaleString(lang)}` : "—"} />
          <Stat label="Data" value={t("{bytes} B", { bytes: payloadBytes.toLocaleString(lang, { useGrouping: false }) })} />
        </div>
      </TabsContent>
    </Tabs>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div translate="no" className="font-mono text-sm font-semibold tabular-nums">{value}</div>
      <div className="text-[10px] tracking-wide text-muted-foreground uppercase">{label}</div>
    </div>
  );
}

function LogoUploader({
  design,
  onChange,
  payloadBytes,
}: {
  design: QRDesign;
  onChange: (patch: Partial<QRDesign>) => void;
  payloadBytes: number;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) {
      toast.error(message("Use a PNG, JPG, WebP, GIF or SVG image."));
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      toast.error(message("That image is larger than 5 MB."));
      return;
    }
    setBusy(true);
    try {
      const logo = await prepareLogo(file);
      const patch: Partial<QRDesign> = { logo };
      // Raise only as far as the content still fits: the largest code holds 1,273 bytes at High, 1,663 at Quartile.
      const raised = payloadBytes <= 1273 ? "H" : payloadBytes <= 1663 ? "Q" : null;
      if ((design.errorCorrection === "L" || design.errorCorrection === "M") && raised) {
        patch.errorCorrection = raised;
        toast.success(message("Logo added"), {
          description: message(`Error correction was raised to ${raised} to keep the code readable.`),
        });
      } else {
        toast.success(message("Logo added"));
      }
      onChange(patch);
    } catch {
      toast.error(message("Couldn't read that image."));
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <>
      <ControlGroup title="Logo" description="Processed on your device — images are never uploaded anywhere.">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFile(e.dataTransfer.files[0]);
          }}
          className={cn(
            "flex items-center gap-4 rounded-xl border border-dashed p-4 transition-colors",
            dragging ? "border-primary bg-accent" : "bg-muted/30",
          )}
        >
          <div className="bg-checker flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-lg ring-1 ring-foreground/10">
            {design.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={design.logo} alt="Uploaded logo" className="size-full object-contain p-1" />
            ) : (
              <ImagePlus className="size-6 text-zinc-400" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="text-xs text-muted-foreground">
              Drop an image here, or choose a file. PNG/SVG with transparency looks best.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" className="h-auto min-h-7 max-w-full py-1" onClick={() => inputRef.current?.click()} disabled={busy}>
                <Upload /> {design.logo ? "Replace" : "Upload logo"}
              </Button>
              {design.logo && (
                <Button size="sm" variant="outline" className="h-auto min-h-7 max-w-full py-1" onClick={() => onChange({ logo: null })}>
                  <Trash2 /> Remove
                </Button>
              )}
            </div>
          </div>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPTED.join(",")}
            className="sr-only"
            aria-label="Upload logo"
            onChange={(e) => handleFile(e.target.files?.[0])}
          />
        </div>
      </ControlGroup>

      <div className={cn("space-y-5", !design.logo && "pointer-events-none opacity-50")} aria-disabled={!design.logo}>
        <SliderField
          label="Logo size"
          value={Math.round(design.logoSize * 100)}
          min={10}
          max={50}
          onChange={(v) => onChange({ logoSize: v / 100 })}
          format={(v, lang) => (v / 100).toLocaleString(lang, { style: "percent" })}
          hint="Share of the code's error-correction budget the logo may cover. The logo is sized automatically so the data stays recoverable — higher error correction allows a bigger logo."
        />
        <SliderField
          label="Clear space around logo"
          value={design.logoMargin}
          min={0}
          max={4}
          onChange={(logoMargin) => onChange({ logoMargin })}
          format={moduleCount}
        />
        <SwitchRow
          label="Hide dots behind logo"
          description="Clears the pattern under the logo for a cleaner look."
          checked={design.hideBackgroundDots}
          onChange={(hideBackgroundDots) => onChange({ hideBackgroundDots })}
        />
      </div>
    </>
  );
}
