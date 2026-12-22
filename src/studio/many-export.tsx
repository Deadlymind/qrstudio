"use client";
import { Download } from "lucide-react";
import { useMemo } from "react";
import { locale, plural, t } from "@/i18n";
import { Choices } from "@/parts/controls";
import { once } from "@/parts/once";
import { encode } from "@/qr/encode";
import { buildScene } from "@/qr/scene";
import { useLocale } from "@/use-locale";
import { CodePicture } from "./code-picture";
import { useDesk } from "./desk";
import { Bar, groundOf } from "./stage";
import type { Many } from "./use-many";
import { leftOut, type ManyFiles } from "./use-many-files";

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

/** How things are with the rows that can become codes, in a sentence. */
export function manyState({ ready, seen, bad }: Many): string {
  if (!ready.length) return t("No row can become a code yet.");
  if (seen < ready.length) return t("Reading the codes back: {done} of {all}", { done: seen.toLocaleString(locale()), all: ready.length.toLocaleString(locale()) });
  if (bad) return plural(bad, "{count} code can't be read in this design.", "{count} codes can't be read in this design.");
  return plural(ready.length, "{count} code made and read back.", "{count} codes made and read back.");
}

/** How far a file is, in the two steps it takes. */
const progress = ({ step, done, all }: NonNullable<ManyFiles["task"]>): string => {
  const values = { done: done.toLocaleString(locale()), all: all.toLocaleString(locale()) };
  return step === "reading" ? t("Reading the codes back: {done} of {all}", values) : t("Making the files: {done} of {all}", values);
};

/** Where all the codes leave the page. */
export function ManyExport({ files }: { files: ManyFiles }) {
  useLocale();
  const { doc } = useDesk();
  const { format, setFormat, task, stop, none, left, zip, sheets, pages } = files;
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
      <div className="progress" data-busy={task ? "" : undefined}>
        {task ? (
          <>
            <progress max={task.all} value={task.done} aria-label="Progress" />
            <span data-user-content="">{progress(task)}</span>
          </>
        ) : null}
        {/* The same button starts and stops, so that whoever uses the keys keeps their place. */}
        <button type="button" className={task ? "btn-line" : "btn export-main"} aria-disabled={!task && none} onClick={once(task ? stop : zip)}>
          {task ? null : <Download size={22} strokeWidth={2.5} aria-hidden />}
          {task ? "Stop" : "Download ZIP"}
        </button>
      </div>
      {left && !none ? (
        <p className="note" data-user-content="">
          {leftOut(left)}
        </p>
      ) : null}
      <div className="export-more">
        <button type="button" className="btn-text" disabled={none || !!task} onClick={once(sheets)}>
          Download sticker sheet
        </button>
        {none ? null : (
          <span className="note" data-user-content="">
            {plural(pages, "{count} page {paper}", "{count} pages {paper}", { paper: doc.piece.paper })}
          </span>
        )}
      </div>
      <p className="note">Size and shape of the stickers are set in the Print tab, under Sticker sheet.</p>
    </div>
  );
}

/** The same beside the small picture at the top of a phone. */
export function ManyBar({ many, files }: { many: Many; files: ManyFiles }) {
  useLocale();
  const { task, stop, none, zip } = files;
  return (
    <Bar label={task ? t("Stop") : t("Download ZIP")} off={none} run={task ? stop : zip}>
      <p data-user-content="">{task ? progress(task) : manyState(many)}</p>
    </Bar>
  );
}
