"use client";
import { Check } from "lucide-react";
import { t } from "@/i18n";
import { NumberField } from "@/parts/controls";
import { weave } from "@/parts/rich";
import { distanceFor, honest, widthFor } from "@/qr/reach";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { widths } from "./state";
import { distance as distances, setUnits, useUnits, width as printed } from "./units";

/** How far away the code reads at its printed width, in metres; null when it does not read at all. */
export function useDistance(): { metres: number | null; setMetres: (metres: number) => void } {
  const { doc, edit, reach } = useDesk();
  const { pixels, modules } = reach;
  return {
    metres: pixels === null ? null : honest(distanceFor(doc.width / 1000, modules, pixels)),
    setMetres: (metres) => {
      if (pixels === null) return;
      // Rounded up to whole millimetres, so that the code never comes out too small.
      const width = Math.ceil(widthFor(metres, modules, pixels) * 1000);
      edit((now) => ({ ...now, width: Math.min(widths.max, Math.max(widths.min, width)) }), "width");
    },
  };
}

/** The honest line. Both figures can be set, and each one moves the other. */
export function ReachLine() {
  useLocale();
  const { doc, edit, reach, busy, shown } = useDesk();
  const units = useUnits();
  const { metres, setMetres } = useDistance();
  if (!shown.scene) return null;
  if (metres === null || reach.pixels === null) {
    return (
      <p className="reach reach-bad" role="status">
        <span className="hazard" aria-hidden="true" />
        <span>The decoder can&apos;t read this design.</span>
      </p>
    );
  }
  const farthest = distanceFor(widths.max / 1000, reach.modules, reach.pixels);
  const nearest = distanceFor(widths.min / 1000, reach.modules, reach.pixels);
  return (
    <div className="reach" aria-busy={busy}>
      <Check className="reach-sign" size={22} strokeWidth={4} aria-hidden />
      <p data-user-content="">
        {weave(t("Reads from about {distance} when printed {width} wide."), {
          distance: (
            <span className="quantity">
              <NumberField
                label={units === "metric" ? t("Distance in metres") : t("Distance in feet")}
                value={honest(distances.out(metres, units))}
                min={honest(distances.out(nearest, units))}
                max={Math.floor(distances.out(farthest, units))}
                step={0.5}
                onChange={(value) => setMetres(distances.in(value, units))}
              />
              <span>{distances.unit(units)}</span>
            </span>
          ),
          width: (
            <span className="quantity">
              <NumberField
                label={units === "metric" ? t("Printed width in centimetres") : t("Printed width in inches")}
                value={printed.out(doc.width, units)}
                min={printed.out(widths.min, units)}
                max={printed.out(widths.max, units)}
                onChange={(value) => edit((now) => ({ ...now, width: printed.in(value, units) }), "width")}
              />
              <span>{printed.unit(units)}</span>
            </span>
          ),
        })}
      </p>
      <button type="button" className="units" onClick={() => setUnits(units === "metric" ? "imperial" : "metric")}>
        {units === "metric" ? "Use inches and feet" : "Use centimetres and metres"}
      </button>
    </div>
  );
}
