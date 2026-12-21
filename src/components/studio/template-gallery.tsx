"use client";

import { useMemo } from "react";
import { Check } from "lucide-react";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { cn } from "@/lib/utils";
import { useQRImage } from "@/hooks/use-qr-image";
import { DEFAULT_DESIGN, TEMPLATES, applyTemplate, type DesignTemplate, type QRDesign } from "@/lib/qr/design";

function isActive(design: QRDesign, t: DesignTemplate) {
  return (Object.keys(t.design) as (keyof QRDesign)[]).every(
    (k) => JSON.stringify(design[k]) === JSON.stringify(t.design[k]),
  );
}

function TemplateCard({
  template,
  sample,
  active,
  onSelect,
}: {
  template: DesignTemplate;
  sample: string;
  active: boolean;
  onSelect: () => void;
}) {
  const design = useMemo(() => applyTemplate({ ...DEFAULT_DESIGN, quietZone: 2 }, template), [template]);
  const { url } = useQRImage(sample, design, 240);
  const bg = design.background;
  const bgCss = bg.mode === "solid" ? bg.color : `linear-gradient(135deg, ${bg.color}, ${bg.color2})`;

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={active}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-xl border bg-background text-start transition-all outline-none hover:-translate-y-0.5 hover:shadow-lg focus-visible:ring-3 focus-visible:ring-ring/40 dark:bg-input/10",
        active ? "border-primary ring-2 ring-primary/25" : "hover:border-primary/40",
      )}
    >
      <div className="aspect-square p-3" style={{ background: bgCss }}>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt="" className="size-full" draggable={false} />
        ) : (
          <div className="size-full animate-pulse rounded-lg bg-black/5" />
        )}
      </div>
      <div className="flex items-center justify-between gap-1 border-t px-2.5 py-2">
        <div className="min-w-0">
          <div className="wrap-anywhere text-xs font-semibold">{template.name}</div>
          <div className="wrap-anywhere text-[10px] text-muted-foreground">{template.tags.join(" · ")}</div>
        </div>
        {active && (
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Check className="size-3" />
          </span>
        )}
      </div>
    </button>
  );
}

export function TemplateGallery({
  design,
  onApply,
}: {
  design: QRDesign;
  onApply: (t: DesignTemplate) => void;
}) {
  useLocale();
  const sample = t("https://example.com/qrstudio");
  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3 xl:grid-cols-4">
      {TEMPLATES.map((t) => (
        <TemplateCard key={t.id} template={t} sample={sample} active={isActive(design, t)} onSelect={() => onApply(t)} />
      ))}
    </div>
  );
}
