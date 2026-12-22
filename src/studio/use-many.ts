"use client";
import { useDeferredValue, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { readTable } from "@/files/csv";
import { t } from "@/i18n";
import { edited, toast, useDraft } from "@/kit";
import { matchColumns, nameColumn, readSheet, rowsOf, sampleTable, type Mapping, type Row, type Sheet } from "@/many/rows";
import type { ContentType } from "@/qr/content";
import { versionFor } from "@/qr/encode";
import { ask } from "@/work/decoder";
import { keyOf, pack } from "./decoder";
import { useDesk } from "./desk";

/** One code for every row of a table, all in the design of the code on the page. */

/** What the decoder said about contents in one look. */
type Verdicts = { look: string; good: ReadonlyMap<string, boolean> };
const nothing: Verdicts["good"] = new Map();

export type Many = {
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
  /** Rows by position whose content can become a code. */
  ready: number[];
  /** Whether the code of a row reads; undefined until it has been tried. */
  reads: (row: Row) => boolean | undefined;
  /** How many of the ready ones have been tried, and how many of those do not read. */
  seen: number;
  bad: number;
  chosen: number;
  choose: (row: number) => void;
};

export function useMany(on: boolean): Many {
  const { table, doc } = useDesk();
  const [sheet, setSheet] = useState<Sheet>({ text: sampleTable, type: "url", columns: null });
  const [taken, setTaken] = useState(0);
  const [chosen, choose] = useState(0);
  const [verdicts, setVerdicts] = useState<Verdicts>({ look: "", good: nothing });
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
  const opened = useRef(false);
  const draft = useDraft<Sheet>("table", example ? null : sheet, (stored) => {
    const kept = readSheet(stored);
    // Whoever has begun already means what they do. What comes after the first one has been asked for.
    if (kept && (example || opened.current)) lay(kept);
    opened.current = true;
  });
  // The table has no part in the undo of the code, so the message that offers its own has to hear of changes.
  const told = useRef(sheet);
  useEffect(() => {
    if (told.current === sheet) return;
    told.current = sheet;
    edited();
  }, [sheet]);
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
  const ready = useMemo(() => rows.flatMap(({ result }, at) => (result.payload !== null && versionFor(result.payload, design.errorCorrection) !== null ? [at] : [])), [rows, design.errorCorrection]);

  // What has been read in this look stays read. After a change in one row, only that one is tried again.
  const look = keyOf("", design);
  const good = verdicts.look === look ? verdicts.good : nothing;
  const payloads = useMemo(() => ready.map((at) => rows[at].result.payload ?? ""), [ready, rows]);
  const open = useEffectEvent(() => ({ design, contents: [...new Set(payloads)].filter((payload) => !good.has(payload)) }));
  useEffect(() => {
    if (!on || !payloads.length) return;
    let active = true;
    let drop = () => {};
    const timer = setTimeout(() => {
      const { design: wanted, contents } = open();
      if (!contents.length) return;
      void pack(contents[0], wanted).then((work) => {
        if (!active) return;
        // Told code by code, but shown a few times a second.
        let fresh: [string, boolean][] = [];
        let last = 0;
        drop = ask("check", { kind: "check", contents, design: work.design, logo: work.logo }, (news) => {
          if (news.kind === "checked") fresh.push([contents[news.at], news.good]);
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
      active = false;
      clearTimeout(timer);
      drop();
    };
  }, [on, payloads, look]);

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
      // What stood below the table is gone, so the page may have to come back up to it.
      document.getElementById("studio")?.scrollIntoView({ block: "start" });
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
    ready,
    reads: ({ result }) => (result.payload === null ? undefined : good.get(result.payload)),
    seen: payloads.filter((payload) => good.has(payload)).length,
    bad: payloads.filter((payload) => good.get(payload) === false).length,
    chosen: Math.min(chosen, Math.max(0, rows.length - 1)),
    choose,
  };
}
