"use client";
import { useEffect, useRef, useState } from "react";
import { logoPicture, scenePicture, sceneSvgFile } from "@/draw/canvas";
import { namer } from "@/files/zip";
import { plural, rtl, t } from "@/i18n";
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

/** All codes of a table as files: a ZIP of pictures, or sheets of stickers. Only codes that have been read back go into them. */

type Task = { /** First they are read, then the files are made. */ step: "reading" | "making"; done: number; all: number };
export type ManyFiles = {
  format: "png" | "svg";
  setFormat: (format: "png" | "svg") => void;
  /** How far the files are, while they are made. */
  task: Task | null;
  stop: () => void;
  /** Whether there is no row to make a file of. */
  none: boolean;
  /** Rows that cannot be in the files, because of a mistake or a code that does not read. */
  left: number;
  zip: () => void;
  sheets: () => void;
  /** How many sheets the stickers fill. */
  pages: number;
};

const pause = (time = 0) => new Promise((resolve) => setTimeout(resolve, time));
/** Said before and after, so that nobody hangs up signs of which one is missing. */
export const leftOut = (rows: number): string => plural(rows, "{count} row is left out: it has a mistake, or its code can't be read.", "{count} rows are left out: they have mistakes, or their codes can't be read.");

export function useManyFiles(many: Many, on: boolean): ManyFiles {
  useLocale();
  const { doc } = useDesk();
  const { ready, rows, bad, hurry } = many;
  const [format, setFormat] = useState<ManyFiles["format"]>("png");
  const [task, setTask] = useState<Task | null>(null);
  const stopped = useRef(false);
  const none = !ready.length;
  // The codes are read while the visitor may still be changing things: what counts is how they are by the end of it.
  const latest = useRef({ many, doc });
  useEffect(() => {
    latest.current = { many, doc };
  }, [many, doc]);

  type Made = { row: Row; scene: Scene };
  type Lot = { list: readonly Row[]; scenes: Iterable<Made>; doc: typeof doc; step: (done: number) => Promise<boolean> };
  const make = async (work: (lot: Lot) => Promise<{ blob: Blob; name: string } | null>) => {
    if (task) return;
    if (none) return void toast.error(t("No row can become a code yet."));
    stopped.current = false;
    const tell = ({ seen, ready: all }: Many) => setTask({ step: "reading", done: seen, all: all.length });
    tell(many);
    try {
      hurry(true);
      while (latest.current.many.seen < latest.current.many.ready.length) {
        const { seen, bad: failed } = latest.current.many;
        // Where the first ones all fail, it is the design, and nobody has to wait for the rest.
        if (seen >= 20 && failed === seen) break;
        await pause(80);
        if (stopped.current) return;
        tell(latest.current.many);
      }
      const { many: now, doc: then } = latest.current;
      const list = now.ready.flatMap((at) => (now.reads(now.rows[at]) ? [now.rows[at]] : []));
      if (!now.ready.length) return void toast.error(t("No row can become a code yet."));
      if (!list.length) return void toast.error(t("The codes can't be read in this design."), { description: t("Choose darker colours, plainer shapes or a smaller logo.") });
      const { design } = then;
      let last = performance.now();
      const step = async (done: number) => {
        // Lets the page breathe, and the button that stops all this be pressed.
        if (performance.now() - last > 60) {
          setTask({ step: "making", done: Math.min(done, list.length), all: list.length });
          await pause();
          last = performance.now();
        }
        return !stopped.current;
      };
      function* scenes(): Generator<Made> {
        for (const row of list) {
          const code = encode(row.result.payload ?? "", design.errorCorrection);
          if (code) yield { row, scene: buildScene(code, design) };
        }
      }
      const made = await work({ list, scenes: scenes(), doc: then, step });
      if (!made) return;
      save(made.blob, made.name, { next: ["pdfkit"] });
      const missing = now.rows.length - list.length;
      if (missing) toast.info(leftOut(missing), { id: "left-out", duration: 12_000 });
    } catch {
      toast.error(t("The files could not be made."), { description: t("Try a smaller size or fewer rows.") });
    } finally {
      hurry(false);
      setTask(null);
    }
  };

  const zip = () =>
    make(async ({ scenes, doc: { design, width }, step }) => {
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

  const stickersOf = ({ piece }: typeof doc) => ({ ...piece, kind: "stickers", stickerWords: piece.shape === "square" }) as const;
  const sheets = () =>
    make(async ({ list: chosen, scenes, doc: then, step }) => {
      const { design } = then;
      const list: Sticker[] = [];
      const [{ pagesToPdf }, letters] = await Promise.all([import("@/files/pdf"), lettersFor(chosen.map(({ name }) => name), "small")]);
      for (const { row, scene } of scenes) {
        // Under a sticker's code there is room for a name, not for a whole address.
        list.push({ scene, words: row.name.length > 48 ? `${fitDesignName(row.name, 47).trimEnd()}…` : row.name });
        if (!(await step(0))) return null;
      }
      let done = 0;
      // One row alone fills the sheet with copies of its code.
      const made = await walk(stickerPages(stickersOf(then), design, list, letters, rtl()), () => step(done++));
      if (!made) return null;
      return { blob: await pagesToPdf(made, t("Sticker sheet"), design.logo ? await logoPicture(design.logo, 512) : null), name: "sticker-sheet.pdf" };
    });

  useCommands([{ id: "many-zip", title: t("Download ZIP"), group: t("File"), keys: "mod+s", run: () => void zip(), when: on && !none }]);

  return {
    format,
    setFormat,
    task,
    stop: () => {
      stopped.current = true;
    },
    none,
    left: rows.length - ready.length + bad,
    zip: () => void zip(),
    sheets: () => void sheets(),
    pages: Math.ceil((ready.length - bad) / planSheet(stickersOf(doc)).perPage),
  };
}
