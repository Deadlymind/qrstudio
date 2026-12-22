"use client";
import { Download } from "lucide-react";
import { useId } from "react";
import { t } from "@/i18n";
import { SendMenu } from "@/kit";
import { mimeOf } from "@/draw/canvas";
import { Choices, NumberField } from "@/parts/controls";
import { once } from "@/parts/once";
import { MAX_SIZE, MIN_SIZE, SIZE_PRESETS } from "@/qr/design";
import { useLocale } from "@/use-locale";
import { formatNames, useDesk, type Format } from "./desk";
import { useSavedDesigns } from "./saved";
import { widths } from "./state";
import { useUnits, width as printed } from "./units";

const formats = (Object.keys(formatNames) as Format[]).map((value) => ({ value, label: formatNames[value], asIs: true }));

/** Where the code leaves the page. It stands in the same place in every mode that shows the code. */
export function ExportPanel() {
  useLocale();
  const { doc, edit, restyle, format, setFormat, download, missing, making, makeFile, copyPicture, setDialog, enlarge } = useDesk();
  const units = useUnits();
  const kept = useSavedDesigns().some(({ id }) => id === doc.saved?.id);
  const size = useId();
  return (
    <div className="export">
      <div className="export-kind">
        <Choices legend="File format" quiet value={format} options={formats} onChange={setFormat} />
        <div className="export-size">
          {format === "pdf" ? (
            <>
              <label htmlFor={size}>Width</label>
              <NumberField
                id={size}
                value={printed.out(doc.width, units)}
                min={printed.out(widths.min, units)}
                max={printed.out(widths.max, units)}
                onChange={(value) => edit((now) => ({ ...now, width: printed.in(value, units) }), "width")}
              />
              <span translate="no">{printed.unit(units)}</span>
            </>
          ) : (
            <>
              <label htmlFor={size}>Size</label>
              <select id={`${size}-list`} aria-label="Usual sizes" value={(SIZE_PRESETS as readonly number[]).includes(doc.design.size) ? doc.design.size : ""} onChange={(event) => restyle({ size: Number(event.currentTarget.value) })}>
                <option value="" disabled hidden>
                  …
                </option>
                {SIZE_PRESETS.map((each) => (
                  <option key={each} value={each}>
                    {each}
                  </option>
                ))}
              </select>
              <NumberField id={size} value={doc.design.size} min={MIN_SIZE} max={MAX_SIZE} step={64} onChange={(value) => restyle({ size: Math.round(value) }, "size")} />
              <span translate="no">px</span>
            </>
          )}
        </div>
      </div>
      <button type="button" className="btn export-main" onClick={once(download)} aria-disabled={!!missing} aria-describedby={missing ? `${size}-why` : undefined} data-user-content="">
        <Download size={22} strokeWidth={2.5} aria-hidden />
        {making ? t("Making the file…") : t("Download {format}", { format: formatNames[format] })}
      </button>
      {missing ? (
        <p className="note" id={`${size}-why`} data-user-content="">
          {missing}
        </p>
      ) : null}
      <div className="export-more">
        <button type="button" className="btn-text" onClick={copyPicture} aria-disabled={!!missing}>
          Copy image
        </button>
        <button type="button" className="btn-text" onClick={() => setDialog("saved")}>
          {kept ? "Save changes" : "Save design"}
        </button>
        <SendMenu className="btn-text" like={{ name: "qr-code.png", type: mimeOf.png }} make={async () => [await makeFile("png")]} disabled={!!missing} />
        <button type="button" className="btn-text" onClick={enlarge} aria-disabled={!!missing}>
          Full screen
        </button>
      </div>
    </div>
  );
}
