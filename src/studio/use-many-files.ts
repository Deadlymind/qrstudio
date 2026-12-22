"use client";
import { useMemo, useRef, useState } from "react";
import { logoPicture, scenePicture, sceneSvgFile } from "@/draw/canvas";
import { namer } from "@/files/zip";
import { rtl, t } from "@/i18n";
import { save, toast, useCommands } from "@/kit";
import type { Row } from "@/many/rows";
import { lettersFor } from "@/print/letters";
import { planSheet, stickerPages, type Sticker } from "@/print/pieces";
import { fitDesignName } from "@/qr/content";
import { encode } from "@/qr/encode";
import { buildScene, type Scene } from "@/qr/scene";
import { useLocale } from "@/use-locale";
import { walk } from "@/work/steps";
import { useDesk } from "./desk";
import type { Many } from "./use-many";

/** All codes of a table as files: a ZIP of pictures, or sheets of stickers. */

type Task = { done: number; all: number };
export type ManyFiles = {
  format: "png" | "svg";
  setFormat: (format: "png" | "svg") => void;
  /** How far the files are, while they are made. */
  task: Task | null;
  stop: () => void;
  /** Whether there is no row to make a file of. */
  none: boolean;
  zip: () => void;
  sheets: () => void;
  /** How many sheets the stickers fill. */
  pages: number;
};

export function useManyFiles({ ready, rows }: Many, on: boolean): ManyFiles {
  useLocale();
  const { doc } = useDesk();
  const { design, piece, width } = doc;
  const [format, setFormat] = useState<ManyFiles["format"]>("png");
  const [task, setTask] = useState<Task | null>(null);
  const stopped = useRef(false);
  const none = !ready.length;
  const all = ready.length;

  const make = async (work: (scenes: Iterable<{ row: Row; scene: Scene }>, step: (done: number) => Promise<boolean>) => Promise<{ blob: Blob; name: string } | null>) => {
    if (task) return;
    if (none) return void toast.error(t("No row can become a code yet."));
    stopped.current = false;
    setTask({ done: 0, all });
    let last = performance.now();
    const step = async (done: number) => {
      // Lets the page breathe, and the button that stops all this be pressed.
      if (performance.now() - last > 60) {
        setTask({ done: Math.min(done, all), all });
        await new Promise((resolve) => setTimeout(resolve));
        last = performance.now();
      }
      return !stopped.current;
    };
    function* scenes() {
      for (const at of ready) {
        const code = encode(rows[at].result.payload ?? "", design.errorCorrection);
        if (code) yield { row: rows[at], scene: buildScene(code, design) };
      }
    }
    try {
      const made = await work(scenes(), step);
      if (made) save(made.blob, made.name, { next: ["pdfkit"] });
    } catch {
      toast.error(t("The files could not be made."), { description: t("Try a smaller size or fewer rows.") });
    } finally {
      setTask(null);
    }
  };

  const zip = () =>
    make(async (scenes, step) => {
      const { zip: pack } = await import("@/files/zip");
      const name = namer();
      const entries: { name: string; bytes: Uint8Array<ArrayBuffer> }[] = [];
      for (const { row, scene } of scenes) {
        const blob = format === "svg" ? sceneSvgFile(scene, design.size, row.name) : await scenePicture(scene, "png", design.size, width / 1000);
        entries.push({ name: name(row.name, format, "code"), bytes: new Uint8Array(await blob.arrayBuffer()) });
        if (!(await step(entries.length))) return null;
      }
      return { blob: pack(entries, new Date()), name: "qr-codes.zip" };
    });

  const stickers = { ...piece, kind: "stickers", stickerWords: piece.shape === "square" } as const;
  const sheets = () =>
    make(async (scenes, step) => {
      const list: Sticker[] = [];
      const [{ pagesToPdf }, letters] = await Promise.all([import("@/files/pdf"), lettersFor(rows.map(({ name }) => name), "small")]);
      for (const { row, scene } of scenes) {
        // Under a sticker's code there is room for a name, not for a whole address.
        list.push({ scene, words: row.name.length > 48 ? `${fitDesignName(row.name, 47).trimEnd()}…` : row.name });
        if (!(await step(0))) return null;
      }
      let done = 0;
      // One row alone fills the sheet with copies of its code.
      const made = await walk(stickerPages(stickers, design, list, letters, rtl()), () => step(done++));
      if (!made) return null;
      return { blob: await pagesToPdf(made, t("Sticker sheet"), design.logo ? await logoPicture(design.logo, 512) : null), name: "sticker-sheet.pdf" };
    });

  useCommands([{ id: "many-zip", title: t("Download ZIP"), group: t("File"), keys: "mod+s", run: () => void zip(), when: on && !none }]);

  const first = none ? null : rows[ready[0]].result.payload;
  const perPage = useMemo(() => {
    const code = first ? encode(first, design.errorCorrection) : null;
    return code ? planSheet({ ...piece, kind: "stickers", stickerWords: piece.shape === "square" }, buildScene(code, design)).perPage : 1;
  }, [first, design, piece]);

  return {
    format,
    setFormat,
    task,
    stop: () => {
      stopped.current = true;
    },
    none,
    zip: () => void zip(),
    sheets: () => void sheets(),
    pages: Math.ceil(all / perPage),
  };
}
