"use client";
import { Check, Download, Printer, Table as TableIcon, X } from "lucide-react";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from "react";
import { logoPicture, scenePicture, sceneSvgFile } from "@/draw/canvas";
import { readTable } from "@/files/csv";
import { namer } from "@/files/zip";
import { locale, plural, rtl, t } from "@/i18n";
import { save, toast, useCommands, useDraft } from "@/kit";
import { Choices } from "@/parts/controls";
import { matchColumns, mostRows, nameColumn, readSheet, rowsOf, sampleTable, type Mapping, type Row, type Sheet } from "@/many/rows";
import { prepareLetters, setLetters } from "@/print/letters";
import { planSheet, stickerPages, type Sticker } from "@/print/pieces";
import { CONTENT_TYPE_MAP, CONTENT_TYPES, type ContentType } from "@/qr/content";
import { encode } from "@/qr/encode";
import { buildScene, type Scene } from "@/qr/scene";
import { useLocale } from "@/use-locale";
import { ask } from "@/work/decoder";
import { CodePicture } from "./code-picture";
import { pack } from "./decoder";
import { useDesk } from "./desk";
import { groundOf } from "./stage";

/** One code for every row of a table, all in the design of the code on the page. */

type Checked = { key: string; good: Record<number, boolean>; done: boolean };
type Many = {
  text: string;
  setText: (text: string) => void;
  /** Whether the table is still the one that came with the page. */
  example: boolean;
  showExample: () => void;
  empty: () => void;
  type: ContentType;
  setType: (type: ContentType) => void;
  head: string[];
  mapping: Mapping;
  setColumn: (field: string, column: number) => void;
  names: number;
  setNames: (column: number) => void;
  rows: Row[];
  total: number;
  checked: Checked | null;
  /** Rows by position whose content can become a code. */
  ready: number[];
  chosen: number;
  choose: (row: number) => void;
};

export function useMany(on: boolean): Many {
  const { table, doc } = useDesk();
  const [sheet, setSheet] = useState<Sheet>({ text: sampleTable, type: "url", columns: null });
  const [taken, setTaken] = useState(0);
  const [chosen, choose] = useState(0);
  const [checked, setChecked] = useState<Checked | null>(null);
  const { text, type, columns } = sheet;
  const example = text === sampleTable;
  const lay = (next: Sheet) => {
    setSheet(next);
    choose(0);
  };
  // A table that came in as a file replaces what was in the field.
  if (table && table.at !== taken) {
    setTaken(table.at);
    lay({ ...sheet, text: table.text, columns: null });
  }
  const draft = useDraft<Sheet>("table", example ? null : sheet, (stored) => {
    const kept = readSheet(stored);
    // Whoever has begun already means what they do.
    if (kept && example) lay(kept);
  });
  const later = useDeferredValue(text);
  const read = useMemo(() => readTable(later), [later]);
  // Set by hand, the columns hold as long as the table keeps its headings.
  const shape = `${type}:${read.head.join("\u0000")}`;
  const guess = useMemo(() => {
    const mapping = matchColumns(type, read);
    return { mapping, names: nameColumn(read, mapping) };
  }, [type, read]);
  const { mapping, names } = columns?.shape === shape ? columns : guess;
  const rows = useMemo(() => rowsOf(type, read, mapping, names), [type, read, mapping, names]);
  const { design } = doc;
  const ready = useMemo(() => rows.flatMap(({ result }, at) => (result.payload !== null && encode(result.payload, design.errorCorrection) ? [at] : [])), [rows, design.errorCorrection]);

  useEffect(() => {
    if (!on || !ready.length) return;
    let active = true;
    let drop = () => {};
    const contents = ready.map((at) => rows[at].result.payload ?? "");
    const key = JSON.stringify([contents, { ...design, logo: design.logo?.length, size: 0 }]);
    const timer = setTimeout(() => {
      void pack(contents[0], design).then((work) => {
        if (!active) return;
        setChecked({ key, good: {}, done: false });
        // Told row by row, but shown a few times a second.
        let fresh: Record<number, boolean> = {};
        let last = 0;
        drop = ask("check", { kind: "check", contents, design: work.design, logo: work.logo }, (news) => {
          if (news.kind === "checked") fresh[ready[news.at]] = news.good;
          const now = performance.now();
          if (news.kind !== "done" && now - last < 150) return;
          last = now;
          const part = fresh;
          fresh = {};
          setChecked((before) => (before?.key === key ? { key, good: { ...before.good, ...part }, done: news.kind === "done" } : before));
        });
      });
    }, 500);
    return () => {
      active = false;
      clearTimeout(timer);
      drop();
    };
  }, [on, ready, rows, design]);

  return {
    text,
    setText: (next) => setSheet((now) => ({ ...now, text: next })),
    example,
    showExample: () => {
      lay({ text: sampleTable, type: "url", columns: null });
      void draft.forget();
    },
    empty: () => {
      lay({ ...sheet, text: "" });
      if (!example) toast.info(t("Emptied the table"), { id: "table", action: { label: t("Undo"), onClick: () => lay(sheet) } });
    },
    type,
    setType: (next) => setSheet((now) => ({ ...now, type: next })),
    head: read.head,
    mapping,
    setColumn: (field, column) => setSheet((now) => ({ ...now, columns: { shape, names, mapping: { ...mapping, [field]: column } } })),
    names,
    setNames: (column) => setSheet((now) => ({ ...now, columns: { shape, mapping, names: column } })),
    rows,
    total: read.rows.length,
    checked,
    ready,
    chosen: Math.min(chosen, Math.max(0, rows.length - 1)),
    choose,
  };
}

const shownRows = 150;
const kinds = CONTENT_TYPES.map(({ id, label }) => ({ id, label }));

export function ManyPanel({ many }: { many: Many }) {
  useLocale();
  const { pickTable } = useDesk();
  const id = useId();
  const { type, head, mapping, rows, total, checked, ready, chosen } = many;
  const { fields } = CONTENT_TYPE_MAP[type];
  const seen = checked ? Object.keys(checked.good).length : 0;
  const bad = checked ? Object.values(checked.good).filter((good) => !good).length : 0;
  return (
    <section className="panel many" aria-labelledby="many-title">
      <div className="panel-head">
        <h2 id="many-title">One code for every row</h2>
        <p className="lead">Paste a list or a table. Every code gets the design you have made, and is read back before you get it.</p>
      </div>
      <div className="many-in">
        <div className="field">
          <label htmlFor={`${id}-text`}>Your table</label>
          <textarea
            id={`${id}-text`}
            rows={9}
            spellCheck={false}
            dir="ltr"
            translate="no"
            wrap="off"
            aria-describedby={`${id}-help`}
            value={many.text}
            onChange={(event) => many.setText(event.currentTarget.value)}
            onPaste={(event) => {
              // One's own rows take the place of the example, wherever the cursor is.
              const pasted = event.clipboardData.getData("text/plain");
              if (!many.example || !pasted) return;
              event.preventDefault();
              many.setText(pasted);
            }}
          />
          <p className="note" id={`${id}-help`}>
            {many.example ? "Nine trees of a park, as an example. Paste your own rows over them." : "Copy the rows in your spreadsheet, with their headings, and paste them here."}
          </p>
        </div>
        <div className="many-do">
          <button type="button" className="btn-line" onClick={pickTable}>
            <TableIcon size={20} strokeWidth={2.25} aria-hidden />
            Open a CSV file
          </button>
          {many.text ? (
            <button type="button" className="btn-text" onClick={many.empty}>
              Empty it
            </button>
          ) : (
            <button type="button" className="btn-text" onClick={many.showExample}>
              Try it with the trees of a park
            </button>
          )}
        </div>
      </div>
      {rows.length ? (
        <>
          <div className="many-map">
            <div className="field">
              <label htmlFor={`${id}-kind`}>What each code opens</label>
              <select id={`${id}-kind`} value={type} onChange={(event) => many.setType(event.currentTarget.value as ContentType)}>
                {kinds.map((kind) => (
                  <option key={kind.id} value={kind.id}>
                    {kind.label}
                  </option>
                ))}
              </select>
            </div>
            {fields.map(({ key, label }) => (
              <Column key={key} id={`${id}-${key}`} label={label} head={head} value={mapping[key] ?? -1} none="Leave it out" onChange={(column) => many.setColumn(key, column)} />
            ))}
            <Column id={`${id}-names`} label="File names" head={head} value={many.names} none="Name them after the content" onChange={many.setNames} />
          </div>
          <p className="many-state" role="status" data-user-content="">
            {!ready.length
              ? t("No row can become a code yet.")
              : !checked || seen < ready.length
                ? t("Reading them back: {done} of {all}", { done: seen.toLocaleString(locale()), all: ready.length.toLocaleString(locale()) })
                : bad
                  ? plural(bad, "{count} code can't be read in this design.", "{count} codes can't be read in this design.")
                  : plural(ready.length, "{count} code made and read back.", "{count} codes made and read back.")}
            {rows.length > ready.length ? ` ${plural(rows.length - ready.length, "{count} row needs a look.", "{count} rows need a look.")}` : ""}
            {total > mostRows ? ` ${t("Only the first {most} rows are used.", { most: mostRows.toLocaleString(locale()) })}` : ""}
          </p>
          <div className="many-table" tabIndex={0} role="region" aria-label="The rows of your table">
            <table>
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">Content</th>
                  <th scope="col">Result</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(0, shownRows).map((row, at) => {
                  const [problem] = Object.values(row.result.errors);
                  const good = checked?.good[at];
                  return (
                    <tr key={at} aria-selected={at === chosen} onClick={() => many.choose(at)}>
                      <td>
                        <button type="button" data-user-content="" dir="auto">
                          {row.name || "–"}
                        </button>
                      </td>
                      <td data-user-content="" dir="auto">
                        {row.values[fields[0].key]}
                      </td>
                      <td>
                        {problem ? (
                          <span className="error">{problem}</span>
                        ) : row.result.payload === null ? (
                          <span className="error">Nothing in it</span>
                        ) : !ready.includes(at) ? (
                          <span className="error">Too much content for one QR code</span>
                        ) : good === undefined ? (
                          <span className="verdict verdict-wait">…</span>
                        ) : good ? (
                          <span className="verdict">
                            <Check size={16} strokeWidth={4} aria-hidden /> Reads
                          </span>
                        ) : (
                          <span className="verdict verdict-fail">
                            <X size={16} strokeWidth={4} aria-hidden /> Does not read
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > shownRows ? (
            <p className="note" data-user-content="">
              {plural(rows.length - shownRows, "And {count} more row, which is not listed here but included.", "And {count} more rows, which are not listed here but included.")}
            </p>
          ) : null}
        </>
      ) : null}
      <div className="page-here">
        <ManyPicture many={many} />
        <ManyExport many={many} />
      </div>
    </section>
  );
}

function Column({ id, label, head, value, none, onChange }: { id: string; label: string; head: readonly string[]; value: number; none: string; onChange: (column: number) => void }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))}>
        <option value={-1}>{none}</option>
        {head.map((name, at) => (
          <option key={at} value={at} translate="no">
            {name}
          </option>
        ))}
      </select>
    </div>
  );
}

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

  const make = async (work: (scenes: Iterable<{ row: Row; scene: Scene }>, step: () => Promise<boolean>) => Promise<{ blob: Blob; name: string } | null>) => {
    if (task || none) return;
    stopped.current = false;
    let done = 0;
    const show = () =>
      setTask({
        done,
        all: ready.length,
        stop: () => {
          stopped.current = true;
        },
      });
    show();
    let last = performance.now();
    const step = async () => {
      done += 1;
      // Lets the page breathe, and the button that stops all this be pressed.
      if (performance.now() - last > 60) {
        show();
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
        if (!(await step())) return null;
      }
      return { blob: zip(entries, new Date()), name: "qr-codes.zip" };
    });

  const sheet = () =>
    make(async (scenes, step) => {
      const stickers: Sticker[] = [];
      const [{ pagesToPdf }] = await Promise.all([import("@/files/pdf"), prepareLetters(rows.map(({ name }) => name))]);
      for (const { row, scene } of scenes) {
        stickers.push({ scene, words: row.name });
        if (!(await step())) return null;
      }
      // One sticker alone would fill the sheet with copies of itself, which is what a single code is for.
      const pages = stickerPages({ ...piece, kind: "stickers", stickerWords: piece.shape === "square" }, design, stickers, setLetters, rtl());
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
          <Printer size={18} aria-hidden />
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

