"use client";
import { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { firstLine, readTable } from "@/files/csv";
import { t } from "@/i18n";
import { toast, useDraft, useHistory, type History } from "@/kit";
import { knownHeading, matchColumns, nameColumn, readSheet, rowsOf, sampleTable, tableLanguage, type Mapping, type Row, type Sheet } from "@/many/rows";
import type { ContentType } from "@/qr/content";
import { versionFor } from "@/qr/encode";
import { useLocale } from "@/use-locale";
import { ask } from "@/work/decoder";
import { keyOf, pack } from "./decoder";
import { useDesk } from "./desk";

/** One code for every row of a table, all in the design of the code on the page. */

/** What the decoder said about contents in one look. */
type Verdicts = { look: string; good: ReadonlyMap<string, boolean> };
const nothing: Verdicts["good"] = new Map();

/** What the buttons for undo and redo need. */
export type Steps = Pick<History<unknown>, "undo" | "redo" | "canUndo" | "canRedo">;

const trees: Sheet = { text: sampleTable, type: "url", columns: null };

export type Many = {
  /** The table has steps of its own, apart from those of the code. */
  steps: Steps;
  text: string;
  setText: (text: string) => void;
  /** Whether the table is still the one that came with the page. */
  example: boolean;
  showExample: () => void;
  empty: () => void;
  type: ContentType;
  setType: (type: ContentType) => void;
  head: string[];
  /** Whether the first row names the columns. */
  named: boolean;
  setNamed: (named: boolean) => void;
  mapping: Mapping;
  setColumn: (field: string, column: number) => void;
  names: number;
  setNames: (column: number) => void;
  rows: Row[];
  total: number;
  /** Rows by position whose content can become a code. */
  ready: number[];
  /** Whether the code of a row reads; undefined until it has been tried. */
  reads: (row: Row) => boolean | undefined;
  /** How many of the ready ones have been tried, and how many of those do not read. */
  seen: number;
  bad: number;
  /** Reads on in every tab, because a file is waiting for it. */
  hurry: (on: boolean) => void;
  chosen: number;
  choose: (row: number) => void;
};

export function useMany(on: boolean): Many {
  const { table, doc } = useDesk();
  const page = useLocale();
  const steps = useHistory<Sheet>(trees);
  const { value: sheet, set, reset } = steps;
  const [taken, setTaken] = useState(0);
  const [chosen, choose] = useState(0);
  const [hurried, hurry] = useState(false);
  const [verdicts, setVerdicts] = useState<Verdicts>({ look: "", good: nothing });
  const { text, type, columns, heading } = sheet;
  const example = text === sampleTable;
  const lay = (next: Sheet) => {
    set(next);
    choose(0);
  };
  // A table that came in as a file replaces what was in the field.
  if (table && table.at !== taken) {
    setTaken(table.at);
    lay({ text: table.text, type, columns: null });
  }
  const opened = useRef(false);
  const draft = useDraft<Sheet>("table", example ? null : sheet, (stored) => {
    const kept = readSheet(stored);
    // What comes after the first one has been asked for. Whoever has begun already means what they do.
    if (kept && opened.current) lay(kept);
    else if (kept && example) reset(kept);
    opened.current = true;
  });
  const { ready: looked, savedAt, forget } = draft;
  useEffect(() => {
    // A table that has made room for the trees again must not return with the next visit.
    if (looked && example && savedAt !== null) void forget();
  }, [looked, example, savedAt, forget]);
  const later = useDeferredValue(text);
  const said = heading?.first === firstLine(later) ? heading.is : undefined;
  // What the fields are called in the language of the page is a usual heading too.
  const knows = useMemo(() => (page === "en" ? knownHeading() : knownHeading(t)), [page]);
  const read = useMemo(() => readTable(later, { heading: said, knows }), [later, said, knows]);
  // Set by hand, the columns hold as long as the table keeps its headings.
  const shape = `${type}:${read.head.join("\u0000")}`;
  const guess = useMemo(() => {
    const mapping = matchColumns(type, read, t);
    return { mapping, names: nameColumn(type, read, mapping, t) };
  }, [type, read]);
  const { mapping, names } = columns?.shape === shape ? columns : guess;
  const rows = useMemo(() => rowsOf(type, read, mapping, names, tableLanguage(page)), [type, read, mapping, names, page]);
  const { design } = doc;
  const ready = useMemo(() => rows.flatMap(({ result }, at) => (result.payload !== null && versionFor(result.payload, design.errorCorrection) !== null ? [at] : [])), [rows, design.errorCorrection]);

  // What has been read in this look stays read. After a change in one row, only that one is tried again.
  const look = keyOf("", design);
  const good = verdicts.look === look ? verdicts.good : nothing;
  const payloads = useMemo(() => ready.map((at) => rows[at].result.payload ?? ""), [ready, rows]);
  const open = useEffectEvent(() => ({ design, contents: [...new Set(payloads)].filter((payload) => !good.has(payload)) }));
  const active = on || hurried;
  useEffect(() => {
    if (!active || !payloads.length) return;
    let current = true;
    let drop = () => {};
    const timer = setTimeout(() => {
      const { design: wanted, contents } = open();
      if (!contents.length) return;
      void pack(contents[0], wanted).then((work) => {
        if (!current) return;
        // Told code by code, but shown a few times a second.
        let fresh: [string, boolean][] = [];
        const told = new Set<number>();
        let last = 0;
        drop = ask("check", { kind: "check", contents, design: work.design, logo: work.logo }, (news) => {
          if (news.kind === "checked") {
            fresh.push([contents[news.at], news.good]);
            told.add(news.at);
          }
          // Whatever stopped the decoder, a code it has not read counts as one that can't be read.
          if (news.kind === "done") fresh.push(...contents.flatMap((content, at): [string, boolean][] => (told.has(at) ? [] : [[content, false]])));
          const now = performance.now();
          if (news.kind !== "done" && now - last < 150) return;
          last = now;
          const part = fresh;
          fresh = [];
          setVerdicts((before) => ({ look, good: new Map([...(before.look === look ? before.good : nothing), ...part]) }));
        });
      });
    }, 500);
    return () => {
      current = false;
      clearTimeout(timer);
      drop();
    };
  }, [active, payloads, look]);

  return {
    steps,
    text,
    setText: (next) => set((now) => ({ ...now, text: next }), "text"),
    example,
    showExample: () => lay(trees),
    empty: () => {
      lay({ ...sheet, text: "" });
      if (!example) toast.info(t("Emptied the table"), { id: "table", action: { label: t("Undo"), onClick: () => lay(sheet) } });
      // What stood below the table is gone, so the page may have to come back up to it.
      document.getElementById("studio")?.scrollIntoView({ block: "start" });
    },
    type,
    setType: (next) => set((now) => ({ ...now, type: next })),
    head: read.head,
    named: read.named,
    setNamed: (is) => set((now) => ({ ...now, heading: { first: firstLine(now.text), is } })),
    mapping,
    setColumn: (field, column) => set((now) => ({ ...now, columns: { shape, names, mapping: { ...mapping, [field]: column } } })),
    names,
    setNames: (column) => set((now) => ({ ...now, columns: { shape, mapping, names: column } })),
    rows,
    total: read.rows.length,
    ready,
    reads: ({ result }) => (result.payload === null ? undefined : good.get(result.payload)),
    seen: payloads.filter((payload) => good.has(payload)).length,
    bad: payloads.filter((payload) => good.get(payload) === false).length,
    hurry,
    chosen: Math.min(chosen, Math.max(0, rows.length - 1)),
    choose,
  };
}
