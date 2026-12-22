"use client";
import { Download } from "lucide-react";
import { useMemo } from "react";
import { mimeOf } from "@/draw/canvas";
import { t } from "@/i18n";
import { SendMenu } from "@/kit";
import { once } from "@/parts/once";
import { pageMarkup } from "@/print/page";
import { honest } from "@/qr/distance";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { Bar, NoCode } from "./stage";
import { distance, measure, useUnits, width as printed } from "./units";
import type { Print } from "./use-print";

/** The first sheet as a drawing. */
export function PagePicture({ print }: { print: Print }) {
  useLocale();
  const { shown } = useDesk();
  const page = print.pages?.[0];
  // On the screen the paper has to be drawn as well.
  const markup = useMemo(() => (page ? { __html: `<path fill="#fff" d="M0 0h${page.width}v${page.height}H0z"/>${pageMarkup(page, "sheet")}` } : null), [page]);
  if (!shown.scene) return <NoCode />;
  if (!page || !markup) return <p className="page-wait">{print.pages ? "This browser can't draw the sheet." : "Drawing the sheet…"}</p>;
  return <svg className="page" viewBox={`0 0 ${page.width} ${page.height}`} role="img" aria-label={t("The sheet: {words}", { words: [print.words.headline, print.words.line].filter(Boolean).join(". ") })} dangerouslySetInnerHTML={markup} />;
}

/** Tells the browser's own printing how large the sheet is. */
export function PaperSize({ print }: { print: Print }) {
  const page = print.pages?.[0];
  return page ? <style>{`@page { size: ${page.width}mm ${page.height}mm; margin: 0; }`}</style> : null;
}

/** Where the sheet leaves the page. */
export function PrintExport({ print }: { print: Print }) {
  useLocale();
  const units = useUnits();
  const { missing, metres, wide, ready, making, makeFile, download } = print;
  return (
    <div className="export">
      <p className="reach" data-user-content="">
        {metres === null
          ? t("The decoder can't read this design.")
          : t("On the sheet the code is {width} wide and reads from about {distance}.", { width: measure(printed.out(wide, units), printed.unit(units)), distance: measure(honest(distance.out(metres, units)), distance.unit(units)) })}
      </p>
      <button type="button" className="btn export-main" onClick={once(() => download("pdf"))} aria-disabled={!ready} data-user-content="">
        <Download size={22} strokeWidth={2.5} aria-hidden />
        {making ? t("Making the file…") : t("Download {format}", { format: "PDF" })}
      </button>
      {missing ? (
        <p className="note" data-user-content="">
          {missing}
        </p>
      ) : null}
      <div className="export-more">
        <button type="button" className="btn-text" disabled={!ready} onClick={() => window.print()}>
          Print…
        </button>
        <button type="button" className="btn-text" disabled={!ready} onClick={once(() => download("svg"))} data-user-content="">
          {t("Download {format}", { format: "SVG" })}
        </button>
        <SendMenu className="btn-text" like={{ name: "poster.pdf", type: mimeOf.pdf }} make={async () => [await makeFile("pdf")]} disabled={!ready} />
      </div>
    </div>
  );
}

/** The same beside the small picture at the top of a phone. */
export function PrintBar({ print }: { print: Print }) {
  useLocale();
  const units = useUnits();
  const { missing, metres, ready, making, download } = print;
  return (
    <Bar label={making ? t("Making the file…") : t("Download {format}", { format: "PDF" })} off={!ready} run={() => download("pdf")}>
      <p data-user-content="">{missing ?? (metres === null ? t("The decoder can't read this design.") : t("Reads from about {distance}", { distance: measure(honest(distance.out(metres, units)), distance.unit(units)) }))}</p>
    </Bar>
  );
}
