"use client";
import { Download } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { logoPicture, scenePicture, sceneSvgFile } from "@/draw/canvas";
import { namer } from "@/files/zip";
import { locale, plural, rtl, t } from "@/i18n";
import { save, toast, useCommands } from "@/kit";
import type { Row } from "@/many/rows";
import { Choices } from "@/parts/controls";
import { prepareLetters, setSmallLetters } from "@/print/letters";
import { planSheet, stickerPages, type Sticker } from "@/print/pieces";
import { fitDesignName } from "@/qr/content";
import { encode } from "@/qr/encode";
import { buildScene, type Scene } from "@/qr/scene";
import { useLocale } from "@/use-locale";
import { walk } from "@/work/steps";
import { CodePicture } from "./code-picture";
import { useDesk } from "./desk";
import { groundOf } from "./stage";
import type { Many } from "./use-many";

/** The code of the chosen row. */
export function ManyPicture({ many }: { many: Many }) {
  useLocale();
  const { doc } = useDesk();
  const row = many.rows[many.chosen];
  const payload = row?.result.payload;
  const drawn = useMemo(() => {
    const code = payload ? encode(payload, doc.design.errorCorrection) : null;
    return code ? { code, scene: buildScene(code, doc.design) } : null;
  }, [payload, doc.design]);
  if (!drawn) return <div className="many-none"><p>{many.rows.length ? "This row makes no code yet." : "Your codes will show here, one for every row."}</p></div>;
  return (
    <figure className="many-one" style={{ background: groundOf(doc.design) }}>
      <CodePicture code={drawn.code} scene={drawn.scene} label={t("QR code for {name}", { name: row.name })} />
      {many.example ? <figcaption className="example">An example</figcaption> : null}
    </figure>
  );
}

type Task = { done: number; all: number; stop: () => void };

export function ManyExport({ many, keys = false }: { many: Many; keys?: boolean }) {
  useLocale();
  const { doc, mode } = useDesk();
  const { design, piece, width } = doc;
  const [format, setFormat] = useState<"png" | "svg">("png");
  const [task, setTask] = useState<Task | null>(null);
  const stopped = useRef(false);
  const { ready, rows } = many;
  const none = !ready.length;

  const make = async (work: (scenes: Iterable<{ row: Row; scene: Scene }>, step: (done: number) => Promise<boolean>) => Promise<{ blob: Blob; name: string } | null>) => {
    if (task || none) return;
    stopped.current = false;
    const show = (done: number) =>
      setTask({
        done,
        all: ready.length,
        stop: () => {
          stopped.current = true;
        },
      });
    show(0);
    let last = performance.now();
    const step = async (done: number) => {
      // Lets the page breathe, and the button that stops all this be pressed.
      if (performance.now() - last > 60) {
        show(Math.min(done, ready.length));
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
      if (made) save(made.blob, made.name);
    } catch {
      toast.error(t("The files could not be made."), { description: t("Try a smaller size or fewer rows.") });
    } finally {
      setTask(null);
    }
  };

  const zipped = () =>
    make(async (scenes, step) => {
      const { zip } = await import("@/files/zip");
      const name = namer();
      const entries: { name: string; bytes: Uint8Array<ArrayBuffer> }[] = [];
      for (const { row, scene } of scenes) {
        const blob = format === "svg" ? sceneSvgFile(scene, design.size, row.name) : await scenePicture(scene, "png", design.size, width / 1000);
        entries.push({ name: name(row.name, format, "code"), bytes: new Uint8Array(await blob.arrayBuffer()) });
        if (!(await step(entries.length))) return null;
      }
      return { blob: zip(entries, new Date()), name: "qr-codes.zip" };
    });

  const sheet = () =>
    make(async (scenes, step) => {
      const stickers: Sticker[] = [];
      const [{ pagesToPdf }] = await Promise.all([import("@/files/pdf"), prepareLetters(rows.map(({ name }) => name))]);
      for (const { row, scene } of scenes) {
        // Under a sticker's code there is room for a name, not for a whole address.
        stickers.push({ scene, words: row.name.length > 48 ? `${fitDesignName(row.name, 47).trimEnd()}…` : row.name });
        if (!(await step(0))) return null;
      }
      let done = 0;
      // One row alone fills the sheet with copies of its code.
      const pages = await walk(stickerPages({ ...piece, kind: "stickers", stickerWords: piece.shape === "square" }, design, stickers, setSmallLetters, rtl()), () => step(done++));
      if (!pages) return null;
      return { blob: await pagesToPdf(pages, t("Sticker sheet"), design.logo ? await logoPicture(design.logo, 512) : null), name: "sticker-sheet.pdf" };
    });

  useCommands([{ id: "many-zip", title: t("Download ZIP"), group: t("File"), keys: "mod+s", run: () => void zipped(), when: keys && mode === "many" && !none }]);

  const first = rows[ready[0]]?.result.payload;
  const plan = useMemo(() => {
    const code = first ? encode(first, design.errorCorrection) : null;
    return code ? planSheet({ ...piece, kind: "stickers", stickerWords: piece.shape === "square" }, buildScene(code, design)) : null;
  }, [first, design, piece]);
  return (
    <div className="export">
      <Choices
        legend="File format"
        quiet
        value={format}
        options={[
          { value: "png", label: "PNG", asIs: true },
          { value: "svg", label: "SVG", asIs: true },
        ]}
        onChange={setFormat}
      />
      {task ? (
        <div className="progress">
          <progress max={task.all} value={task.done} aria-label="Progress" />
          <span data-user-content="">{t("{done} of {all}", { done: task.done.toLocaleString(locale()), all: task.all.toLocaleString(locale()) })}</span>
          <button type="button" className="btn-line" onClick={task.stop}>
            Stop
          </button>
        </div>
      ) : (
        <button type="button" className="btn export-main" aria-disabled={none} onClick={() => (none ? toast.error(t("No row can become a code yet.")) : void zipped())}>
          <Download size={22} strokeWidth={2.5} aria-hidden />
          Download ZIP
        </button>
      )}
      <div className="export-more">
        <button type="button" className="btn-text" disabled={none || !!task} onClick={() => void sheet()}>
          Download sticker sheet
        </button>
        {plan && !none ? (
          <span className="note" data-user-content="">
            {plural(Math.ceil(ready.length / plan.perPage), "{count} page {paper}", "{count} pages {paper}", { paper: piece.paper })}
          </span>
        ) : null}
      </div>
      <p className="note">Size and shape of the stickers are set in the Print tab, under Sticker sheet.</p>
    </div>
  );
}
