"use client";
import { useEffect, useState } from "react";
import { logoPicture, mimeOf } from "@/draw/canvas";
import { namer } from "@/files/zip";
import { rtl, t } from "@/i18n";
import { save, toast, useCommands } from "@/kit";
import { lettersFor } from "@/print/letters";
import { pageToSvg, type Page } from "@/print/page";
import { layOut, printedWidth, type PieceKind, type Words } from "@/print/pieces";
import { smallPieces } from "@/print/small";
import type { ContentType, ContentValues } from "@/qr/content";
import { distanceFor, honest } from "@/qr/distance";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import type { Doc } from "./state";

/** Posters, table tents and stickers with the visitor's own words on them. */

export const suggestions: Record<ContentType, readonly [headline: string, line: string]> = {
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

const fileNames: Record<PieceKind, string> = { poster: "poster", tent: "table-tent", stickers: "sticker-sheet" };
type SheetFormat = "pdf" | "svg";

export type Print = {
  /** Null while they are made, and empty when this browser cannot make them. */
  pages: Page[] | null;
  /** All three pieces in small, as the inside of an svg; null until they are made. */
  small: Record<PieceKind, string> | null;
  words: ReturnType<typeof wordsFor>;
  /** How wide the code comes out, in millimetres. */
  wide: number;
  /** From how many metres it reads then; null when it does not. */
  metres: number | null;
  /** What is missing before there can be a sheet, or null. */
  missing: string | null;
  ready: boolean;
  making: boolean;
  makeFile: (format: SheetFormat) => Promise<File>;
  download: (format: SheetFormat) => void;
};

/** The finished sheets, made again shortly after anything changes, and the files made of them. */
export function usePrint(on: boolean): Print {
  useLocale();
  const { doc, shown, address, name, reach, missing, explain } = useDesk();
  const { type, contents, piece, design } = doc;
  const { scene } = shown;
  const words = wordsFor({ type, contents, piece }, address);
  // As text, so that the sheets are only made again when a word really is another one.
  const said = JSON.stringify(words);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [small, setSmall] = useState<Print["small"]>(null);
  const [making, setMaking] = useState(false);

  useEffect(() => {
    if (!on || !scene) return;
    let active = true;
    const set = JSON.parse(said) as Words;
    const lines = [set.headline, set.line, set.address];
    const timer = setTimeout(() => {
      lettersFor(lines, "large")
        .then((letters) => {
          if (active) setPages(layOut(piece, scene, design, set, letters));
        })
        .catch(() => {
          if (active) setPages([]);
        });
    }, 40);
    // The pictures on the choices can wait until the sheet itself is there.
    const later = setTimeout(() => {
      lettersFor(lines, "small")
        .then((letters) => {
          if (active) setSmall(smallPieces(piece, scene, design, set, letters));
        })
        .catch(() => undefined);
    }, 260);
    return () => {
      active = false;
      clearTimeout(timer);
      clearTimeout(later);
    };
  }, [on, piece, scene, design, said]);

  const wide = scene ? printedWidth(piece, scene) : 0;
  const makeFile = async (format: SheetFormat): Promise<File> => {
    if (!pages?.length || missing) throw new Error(missing ?? "");
    const title = words.headline || name;
    let blob: Blob;
    if (format === "svg") blob = new Blob([pageToSvg(pages[0], title)], { type: mimeOf.svg });
    else {
      const { pagesToPdf } = await import("@/files/pdf");
      blob = await pagesToPdf(pages, title, scene?.logo ? await logoPicture(scene.logo.src, 512) : null);
    }
    return new File([blob], namer()(fileNames[piece.kind], format, "poster"), { type: mimeOf[format] });
  };
  const download = (format: SheetFormat) => {
    if (making) return;
    if (missing) return explain();
    setMaking(true);
    makeFile(format)
      .then((file) => save(file, file.name, { next: ["pdfkit", "svgsmith"] }))
      .catch(() => toast.error(t("The sheet could not be made."), { description: t("Try it with fewer words or another logo.") }))
      .finally(() => setMaking(false));
  };
  useCommands([{ id: "print-pdf", title: t("Download {format}", { format: "PDF" }), group: t("File"), keys: "mod+s", run: () => download("pdf"), when: on }]);
  return {
    pages,
    small,
    words,
    wide,
    metres: reach.pixels === null ? null : honest(distanceFor(wide / 1000, reach.modules, reach.pixels)),
    missing,
    ready: !missing && !!pages?.length,
    making,
    makeFile,
    download,
  };
}
