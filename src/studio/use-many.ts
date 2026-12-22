"use client";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { readTable } from "@/files/csv";
import { t } from "@/i18n";
import { toast, useDraft } from "@/kit";
import { matchColumns, nameColumn, readSheet, rowsOf, sampleTable, type Mapping, type Row, type Sheet } from "@/many/rows";
import type { ContentType } from "@/qr/content";
import { versionFor } from "@/qr/encode";
import { ask } from "@/work/decoder";
import { pack } from "./decoder";
import { useDesk } from "./desk";

/** One code for every row of a table, all in the design of the code on the page. */

type Checked = { key: string; good: Record<number, boolean>; done: boolean };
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
  const ready = useMemo(() => rows.flatMap(({ result }, at) => (result.payload !== null && versionFor(result.payload, design.errorCorrection) !== null ? [at] : [])), [rows, design.errorCorrection]);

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
    checked,
    ready,
    chosen: Math.min(chosen, Math.max(0, rows.length - 1)),
    choose,
  };
}
