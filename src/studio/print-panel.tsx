"use client";
import type { ReactNode } from "react";
import { plural, t } from "@/i18n";
import { Choices, Slide, Tick } from "@/parts/controls";
import { papers, planSheet, type Look, type Paper, type Piece, type PieceKind, type StickerShape } from "@/print/pieces";
import { field } from "@/print/small";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { PagePicture, PrintExport } from "./print-export";
import { useUnits, width as printed } from "./units";
import { suggestions, type Print } from "./use-print";

const kinds: readonly { value: PieceKind; label: string }[] = [
  { value: "poster", label: "Poster" },
  { value: "tent", label: "Table tent" },
  { value: "stickers", label: "Sticker sheet" },
];
/** An empty sheet, until there is something to show on it. */
const blank = '<path fill="#fff" d="M24.3 7h83.4v118H24.3z"/>';
const paperOptions = (Object.keys(papers) as Paper[]).map((value) => ({ value, label: value, asIs: value !== "Letter" }));
/** With an edge, because white stands on white here and black on black at night. */
const swatch = (ground: string, text: string) => (
  <svg viewBox="0 0 4 4" aria-hidden="true">
    <path fill={ground} stroke="currentColor" strokeWidth="0.16" d="M.08.08h3.84v3.84H.08z" />
    <path fill={text} d="M1 1h2v2H1z" />
  </svg>
);
const shapes: { value: StickerShape; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "round", label: "Round" },
];

export function PrintPanel({ print }: { print: Print }) {
  useLocale();
  const { doc, edit, shown } = useDesk();
  const units = useUnits();
  const { piece, design } = doc;
  const change = (patch: Partial<Piece>, label?: string) => edit((now) => ({ ...now, piece: { ...now.piece, ...patch } }), label);
  const pieces = kinds.map((kind) => ({
    ...kind,
    art: <svg viewBox={`0 0 ${field.width} ${field.height}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true" dangerouslySetInnerHTML={{ __html: print.small?.[kind.value] ?? blank }} />,
  }));
  const looks: { value: Look; label: string; art: ReactNode }[] = [
    { value: "yellow", label: "Yellow", art: swatch("#ffd22e", "#16130b") },
    { value: "white", label: "White", art: swatch("#ffffff", "#16130b") },
    { value: "ink", label: "Black", art: swatch("#16130b", "#ffd22e") },
    { value: "own", label: "Like the code", art: swatch(design.dotsFill.color, design.transparentBackground ? "#ffffff" : design.background.color) },
  ];
  const paper = papers[piece.paper];
  const count = shown.scene && piece.kind === "stickers" ? planSheet(piece, shown.scene).perPage : 0;
  const [headline, line] = suggestions[doc.type];
  return (
    <section className="panel print" aria-labelledby="print-title">
      <div className="panel-head">
        <h2 id="print-title">Print it with your own words</h2>
      </div>
      <Choices legend="Piece" quiet look="sheets" value={piece.kind} options={pieces} onChange={(kind) => change({ kind, ...(kind === "tent" && piece.paper === "A3" ? { paper: "A4" } : {}) })} />
      <div className="print-side">
        {piece.kind === "stickers" ? (
          <>
            <Slide label="Size of a sticker" unit={printed.unit(units)} min={printed.out(20, units)} max={printed.out(150, units)} step={0.5} value={printed.out(piece.sticker, units)} onChange={(value) => change({ sticker: printed.in(value, units) }, "sticker")} note={<span data-user-content="">{plural(count, "{count} sticker on a sheet", "{count} stickers on a sheet")}</span>} />
            <Slide label="Space between them" unit="mm" min={0} max={20} value={piece.gap} onChange={(gap) => change({ gap }, "gap")} />
            <Tick label="Words under each code" checked={piece.stickerWords && piece.shape === "square"} onChange={(stickerWords) => change({ stickerWords, ...(stickerWords ? { shape: "square" } : {}) })} />
          </>
        ) : null}
        {piece.kind !== "stickers" || (piece.stickerWords && piece.shape === "square") ? (
          <div className="field">
            <label htmlFor="piece-headline">Headline</label>
            <textarea id="piece-headline" rows={piece.kind === "stickers" ? 1 : 2} maxLength={120} dir="auto" value={piece.headline ?? t(headline)} onChange={(event) => change({ headline: event.currentTarget.value }, "headline")} />
          </div>
        ) : null}
        {piece.kind === "stickers" ? null : (
          <>
            <div className="field">
              <label htmlFor="piece-line">Line below it</label>
              <input id="piece-line" type="text" maxLength={160} dir="auto" value={piece.line ?? t(line)} onChange={(event) => change({ line: event.currentTarget.value }, "line")} />
            </div>
            <Tick label="Print the content in letters too" checked={piece.address} onChange={(address) => change({ address })} note={piece.address && print.words.cut ? "It is too long to be typed by hand, so it is left out." : "For people without a phone at hand."} />
          </>
        )}
        {piece.kind === "tent" ? <p className="lead">Print it, fold along the dashed lines, and glue the narrow strip under the base. Both sides then show the same.</p> : null}
      </div>
      <div className="print-side">
        <Choices legend="Paper" value={piece.paper} options={paperOptions} onChange={(next) => change({ paper: next, code: piece.code >= paper.width ? papers[next].width : Math.min(piece.code, papers[next].width) })} />
        {piece.kind === "stickers" ? (
          <>
            <Choices legend="Shape" value={piece.shape} options={shapes} onChange={(shape) => change({ shape })} />
            <Tick label="Cutting lines" checked={piece.cutLines} onChange={(cutLines) => change({ cutLines })} />
          </>
        ) : (
          <Choices legend="Colours" look="tiles" value={piece.look} options={looks} onChange={(look) => change({ look })} />
        )}
        {piece.kind === "poster" ? (
          <Slide label="Width of the code" unit={printed.unit(units)} min={printed.out(30, units)} max={printed.out(paper.width, units)} step={0.5} value={printed.out(Math.min(piece.code, paper.width), units)} onChange={(value) => change({ code: printed.in(value, units) >= paper.width - 1 ? paper.width : printed.in(value, units) }, "poster code")} />
        ) : null}
      </div>
      <p className="note">Print at 100%. “Fit to page” makes everything a little smaller.</p>
      <div className="page-here">
        <PagePicture print={print} />
        <PrintExport print={print} />
      </div>
    </section>
  );
}
