"use client";
import { Download } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { logoPicture, mimeOf } from "@/draw/canvas";
import { namer } from "@/files/zip";
import { plural, rtl, t } from "@/i18n";
import { save, SendMenu, toast, useCommands } from "@/kit";
import { Choices, Slide, Tick } from "@/parts/controls";
import { prepareLetters, setLetters } from "@/print/letters";
import { pageMarkup, pageToSvg, type Page } from "@/print/page";
import { layOut, papers, planSheet, printedWidth, type Look, type Paper, type Piece, type PieceKind, type StickerShape, type Words } from "@/print/pieces";
import type { ContentType, ContentValues } from "@/qr/content";
import { distanceFor, honest } from "@/qr/distance";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { NoCode } from "./stage";
import type { Doc } from "./state";
import { distance, measure, useUnits, width as printed } from "./units";

/** Posters, table tents and stickers with the visitor's own words on them. */

const suggestions: Record<ContentType, readonly [headline: string, line: string]> = {
  url: ["Scan me", "Point your phone's camera here."],
  text: ["Read this", "Point your phone's camera here."],
  wifi: ["Free Wi-Fi", "Scan to join. No typing."],
  email: ["Write to us", "The code starts a new email."],
  phone: ["Call us", "The code dials the number."],
  sms: ["Text us", "The message is already written."],
  whatsapp: ["Chat with us", "The code opens the chat."],
  vcard: ["Keep in touch", "Scan to save the contact."],
  geo: ["Find us here", "The code opens the map."],
  event: ["Save the date", "Scan to put it in your calendar."],
};

/** What the code holds, for people without a phone at hand. */
const spoken = (type: ContentType, values: ContentValues): string => {
  if (type === "url") return values.url.trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
  if (type === "wifi") return values.ssid;
  if (type === "email") return values.to;
  if (type === "phone" || type === "sms" || type === "whatsapp") return values.phone;
  if (type === "vcard") return [values.firstName, values.lastName].filter(Boolean).join(" ");
  if (type === "geo") return values.label || (values.lat && values.lng ? `${values.lat}, ${values.lng}` : "");
  return type === "event" ? values.title : "";
};

/** Nobody types more than this from a wall, and it would be too small to read. */
const longest = 80;

function wordsFor({ type, contents, piece }: Pick<Doc, "type" | "contents" | "piece">, address: string): Words & { /** Whether the content was too long to be printed in letters. */ cut: boolean } {
  const [headline, line] = suggestions[type];
  const said = spoken(type, contents[type]) || (type === "url" ? address : "");
  const cut = said.length > longest;
  return {
    headline: (piece.headline ?? t(headline)).trim(),
    line: (piece.line ?? t(line)).trim(),
    address: piece.address && !cut ? said : "",
    rtl: rtl(),
    cut,
  };
}

/** `pages` is null while they are made, and empty when this browser cannot make them. */
type Print = { pages: Page[] | null; words: ReturnType<typeof wordsFor>; title: string };

/** The finished sheets, made again shortly after anything changes. */
export function usePrint(on: boolean): Print {
  useLocale();
  const { doc, shown, address, name } = useDesk();
  const { type, contents, piece, design } = doc;
  const { scene } = shown;
  const words = wordsFor({ type, contents, piece }, address);
  // As text, so that the sheets are only made again when a word really is another one.
  const said = JSON.stringify(words);
  const [pages, setPages] = useState<Page[] | null>(null);
  useEffect(() => {
    if (!on || !scene) return;
    let active = true;
    const set = JSON.parse(said) as Words;
    const timer = setTimeout(() => {
      prepareLetters([set.headline, set.line, set.address])
        .then(() => {
          if (active) setPages(layOut(piece, scene, design, set, setLetters));
        })
        .catch(() => {
          if (active) setPages([]);
        });
    }, 40);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [on, piece, scene, design, said]);
  return { pages, words, title: words.headline || name };
}

/** The first sheet as a drawing. */
export function PagePicture({ print }: { print: Print }) {
  useLocale();
  const { shown } = useDesk();
  const page = print.pages?.[0];
  // On the screen the paper has to be drawn as well.
  const markup = useMemo(() => (page ? { __html: `<path fill="#fff" d="M0 0h${page.width}v${page.height}H0z"/>${pageMarkup(page, "sheet")}` } : null), [page]);
  if (!shown.scene) return <NoCode />;
  if (!page || !markup) return <p className="page-wait">{print.pages ? "This browser can't draw the sheet." : "Setting the words…"}</p>;
  return <svg className="page" viewBox={`0 0 ${page.width} ${page.height}`} role="img" aria-label={t("The sheet: {words}", { words: [print.words.headline, print.words.line].filter(Boolean).join(". ") })} dangerouslySetInnerHTML={markup} />;
}

const pieces: { value: PieceKind; label: string; art: ReactNode }[] = [
  { value: "poster", label: "Poster", art: <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" d="M5 2h14v20H5z" /><path fill="currentColor" d="M8 11h8v8H8zM8 5h8v3H8z" /></svg> },
  { value: "tent", label: "Table tent", art: <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" d="M6 5h13l3 14H9zM6 5 2 19h7" /><path fill="currentColor" d="M13.5 9H18l1.2 6h-4.5z" /></svg> },
  { value: "stickers", label: "Sticker sheet", art: <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 2h5v5H3zM10 2h5v5h-5zM17 2h5v5h-5zM3 9h5v5H3zM10 9h5v5h-5zM17 9h5v5h-5zM3 16h5v5H3zM10 16h5v5h-5zM17 16h5v5h-5z" /></svg> },
];
const paperOptions = (Object.keys(papers) as Paper[]).map((value) => ({ value, label: value, asIs: value !== "Letter" }));
const swatch = (ground: string, text: string) => (
  <svg viewBox="0 0 4 4" aria-hidden="true">
    <path fill={ground} d="M0 0h4v4H0z" />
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
      <div className="print-what">
        <Choices legend="Piece" quiet look="tiles" value={piece.kind} options={pieces} onChange={(kind) => change({ kind, ...(kind === "tent" && piece.paper === "A3" ? { paper: "A4" } : {}) })} />
        <Choices legend="Paper" value={piece.paper} options={paperOptions} onChange={(next) => change({ paper: next, code: piece.code >= paper.width ? papers[next].width : Math.min(piece.code, papers[next].width) })} />
        {piece.kind === "stickers" ? null : <Choices legend="Colours" look="tiles" value={piece.look} options={looks} onChange={(look) => change({ look })} />}
      </div>
      <div className="print-words">
        {piece.kind === "stickers" ? (
          <>
            <Slide label="Size of a sticker" unit={printed.unit(units)} min={printed.out(20, units)} max={printed.out(150, units)} step={0.5} value={printed.out(piece.sticker, units)} onChange={(value) => change({ sticker: printed.in(value, units) }, "sticker")} note={<span data-user-content="">{plural(count, "{count} sticker on a sheet", "{count} stickers on a sheet")}</span>} />
            <Slide label="Space between them" unit="mm" min={0} max={20} value={piece.gap} onChange={(gap) => change({ gap }, "gap")} />
            <Choices legend="Shape" value={piece.shape} options={shapes} onChange={(shape) => change({ shape })} />
            <Tick label="Cutting lines" checked={piece.cutLines} onChange={(cutLines) => change({ cutLines })} />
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
        {piece.kind === "poster" ? (
          <Slide label="Width of the code" unit={printed.unit(units)} min={printed.out(30, units)} max={printed.out(paper.width, units)} step={0.5} value={printed.out(Math.min(piece.code, paper.width), units)} onChange={(value) => change({ code: printed.in(value, units) >= paper.width - 1 ? paper.width : printed.in(value, units) }, "poster code")} />
        ) : null}
        {piece.kind === "tent" ? <p className="lead">Print it, fold along the dashed lines, and glue the narrow strip under the base. Both sides then show the same.</p> : null}
        <p className="note">Print at 100%. “Fit to page” makes everything a little smaller.</p>
      </div>
      <div className="page-here">
        <PagePicture print={print} />
        <PrintExport print={print} />
      </div>
    </section>
  );
}

export function PrintExport({ print, keys = false }: { print: Print; /** Answers Ctrl+S. Only one of them may. */ keys?: boolean }) {
  useLocale();
  const { doc, shown, reach, missing, mode } = useDesk();
  const units = useUnits();
  const [making, setMaking] = useState(false);
  const { pages, title } = print;
  const { scene } = shown;
  const wide = scene ? printedWidth(doc.piece, scene) : 0;
  const metres = reach.pixels === null ? null : honest(distanceFor(wide / 1000, reach.modules, reach.pixels));
  const names: Record<PieceKind, string> = { poster: "poster", tent: "table-tent", stickers: "sticker-sheet" };
  const make = async (format: "pdf" | "svg"): Promise<File> => {
    if (!pages?.length || missing) throw new Error(missing ?? "");
    let blob: Blob;
    if (format === "svg") blob = new Blob([pageToSvg(pages[0], title)], { type: mimeOf.svg });
    else {
      const { pagesToPdf } = await import("@/files/pdf");
      blob = await pagesToPdf(pages, title, scene?.logo ? await logoPicture(scene.logo.src, 512) : null);
    }
    return new File([blob], namer()(names[doc.piece.kind], format, "poster"), { type: mimeOf[format] });
  };
  const run = (format: "pdf" | "svg") => {
    if (making) return;
    if (missing) return void toast.error(missing);
    setMaking(true);
    make(format)
      .then((file) => save(file, file.name))
      .catch(() => toast.error(t("The sheet could not be made."), { description: t("Try it with fewer words or another logo.") }))
      .finally(() => setMaking(false));
  };
  useCommands([{ id: "print-pdf", title: t("Download PDF"), group: t("File"), keys: "mod+s", run: () => run("pdf"), when: keys && mode === "print" }]);
  return (
    <div className="export">
      <p className="reach" data-user-content="">
        {metres === null
          ? t("The decoder can't read this design.")
          : t("The code is {width} wide on it and reads from about {distance}.", { width: measure(printed.out(wide, units), printed.unit(units)), distance: measure(honest(distance.out(metres, units)), distance.unit(units)) })}
      </p>
      <button type="button" className="btn export-main" onClick={() => run("pdf")} aria-disabled={!!missing || !pages?.length} data-user-content="">
        <Download size={22} strokeWidth={2.5} aria-hidden />
        {making ? t("Making the file…") : t("Download {format}", { format: "PDF" })}
      </button>
      {missing ? (
        <p className="note" data-user-content="">
          {missing}
        </p>
      ) : null}
      <div className="export-more">
        <button type="button" className="btn-text" onClick={() => run("svg")} data-user-content="">
          {t("Download {format}", { format: "SVG" })}
        </button>
        <SendMenu className="btn-text" like={{ name: "poster.pdf", type: mimeOf.pdf }} make={async () => [await make("pdf")]} disabled={!!missing || !pages?.length} />
      </div>
    </div>
  );
}

