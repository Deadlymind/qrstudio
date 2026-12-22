"use client";
import { Bookmark, FilePlus2, Redo2, Undo2 } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { t } from "@/i18n";
import { useCommands } from "@/kit";
import { useLocale } from "@/use-locale";
import { ContentPanel } from "./content-panel";
import { Desk, formatNames, useDesk, type Mode } from "./desk";
import { DesignPanel } from "./design-panel";
import { DetailsPanel } from "./details-panel";
import { useDock } from "./dock";
import { ExportPanel } from "./export-panel";
import { Hero } from "./hero";
import { LogoPanel } from "./logo-panel";
import { ManyBar, ManyExport, ManyPicture } from "./many-export";
import { ManyPanel } from "./many-panel";
import { PagePicture, PaperSize, PrintBar, PrintExport } from "./print-export";
import { PrintPanel } from "./print-panel";
import { SavedDialog } from "./saved-dialog";
import { useSavedDesigns } from "./saved";
import { FullScreen, Stage } from "./stage";
import { TestPanel } from "./test-panel";
import { swapTitle, swapUnits, useUnits } from "./units";
import { useMany, type Steps } from "./use-many";
import { useManyFiles } from "./use-many-files";
import { usePrint } from "./use-print";
import type { Reach } from "./decoder";
import { WarningSheet } from "./warnings";
import "./stage.css";
import "./tool.css";
import "./sheets.css";

const modes: readonly { id: Mode; title: string }[] = [
  { id: "code", title: "Code" },
  { id: "test", title: "Test" },
  { id: "print", title: "Print" },
  { id: "many", title: "Many" },
];

/** The poster, the tool and whatever the page puts below them. All of it shares one code. */
export function Studio({ address, first, children }: { address: string; first: Reach; children?: ReactNode }) {
  return (
    <Desk address={address} first={first}>
      <Workplace />
      {children}
      <SavedDialog />
      <FullScreen />
      <WarningSheet />
    </Desk>
  );
}

function Workplace() {
  useLocale();
  const code = useDesk();
  const { mode } = code;
  const desk = useRef<HTMLDivElement>(null);
  useDock(desk, mode === "print" || mode === "many");
  const print = usePrint(mode === "print");
  const many = useMany(mode === "many");
  const files = useManyFiles(many, mode === "many");
  return (
    <div className="desk" ref={desk} data-mode={mode}>
      <Hero />
      {mode === "print" ? (
        <Stage low={<PrintExport print={print} />} bar={<PrintBar print={print} />}>
          <PagePicture print={print} />
          <PaperSize print={print} />
        </Stage>
      ) : mode === "many" ? (
        <Stage low={<ManyExport files={files} />} bar={<ManyBar many={many} files={files} />}>
          <ManyPicture many={many} />
        </Stage>
      ) : (
        <Stage />
      )}
      <div className="work" id="studio">
        <Toolbar steps={mode === "many" ? many.steps : code} />
        <div role="tabpanel" id="mode-panel" aria-labelledby={`mode-${mode}`} className="mode">
          {mode === "code" ? (
            <div className="code-mode">
              <ContentPanel />
              <DesignPanel />
              <LogoPanel />
              <DetailsPanel />
            </div>
          ) : mode === "test" ? (
            <TestPanel />
          ) : mode === "print" ? (
            <PrintPanel print={print} />
          ) : (
            <ManyPanel many={many} files={files} />
          )}
          {mode === "code" || mode === "test" ? (
            <section className="export-here" aria-label="Download">
              <ExportPanel />
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Toolbar({ steps: { undo, redo, canUndo, canRedo } }: { /** What the open tab is about: the code and its prints, or the table. */ steps: Steps }) {
  useLocale();
  const { mode, setMode, untouched, startNew, dialog, setDialog, enlarge, download, copyPicture, format, pickCode, pickTable, pickLogo } = useDesk();
  const { length: saved } = useSavedDesigns();
  const units = useUnits();
  const top = useRef<HTMLDivElement>(null);
  const go = (next: Mode) => {
    setMode(next);
    top.current?.closest(".work")?.scrollIntoView({ block: "start" });
  };

  // The address says which tab is open, so a reload or a link comes back to it.
  useEffect(() => {
    const wanted = location.hash.slice(1);
    if (wanted === "saved") setDialog("saved");
    const tab = modes.find(({ id }) => id === wanted && id !== "code");
    if (!tab) return;
    setMode(tab.id);
    if (scrollY < 8) document.getElementById("studio")?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [setDialog, setMode]);

  const file = t("File");
  const change = t("Edit");
  const view = t("View");
  const shows = mode === "code" || mode === "test";
  useCommands([
    { id: "download", title: t("Download {format}", { format: formatNames[format] }), group: file, keys: "mod+s", run: download, when: shows },
    { id: "copy", title: t("Copy image"), group: file, keys: "mod+shift+c", run: copyPicture, when: shows },
    { id: "read", title: t("Read a code from a picture"), group: file, keys: "mod+o", run: pickCode, when: mode !== "many" },
    { id: "table", title: t("Open a CSV file"), group: file, keys: mode === "many" ? "mod+o" : undefined, run: pickTable },
    { id: "logo", title: t("Upload logo"), group: file, run: pickLogo },
    { id: "saved", title: t("Saved designs"), group: file, keys: "mod+shift+s", run: () => setDialog(dialog === "saved" ? null : "saved") },
    { id: "new", title: t("New"), group: file, run: startNew, when: !untouched },
    { id: "undo", title: t("Undo"), group: change, keys: "mod+z", run: undo, when: canUndo },
    { id: "redo", title: t("Redo"), group: change, keys: ["mod+shift+z", "mod+y"], run: redo, when: canRedo },
    ...modes.map(({ id, title }, at) => ({ id: `mode-${id}`, title: t(title), group: view, keys: `alt+${at + 1}`, run: () => go(id) })),
    { id: "full", title: t("Full screen"), group: view, run: enlarge, when: shows },
    { id: "units", title: t(swapTitle(units)), group: view, run: swapUnits },
  ]);

  return (
    <div className="toolbar" ref={top}>
      <div className="modes" role="tablist" aria-label="What to do with the code">
        {modes.map(({ id, title }, at) => (
          <button
            key={id}
            id={`mode-${id}`}
            type="button"
            role="tab"
            aria-selected={id === mode}
            aria-controls="mode-panel"
            tabIndex={id === mode ? 0 : -1}
            onClick={() => go(id)}
            onKeyDown={(event) => {
              const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!step) return;
              event.preventDefault();
              const way = document.documentElement.dir === "rtl" ? -step : step;
              const next = modes[(at + way + modes.length) % modes.length].id;
              go(next);
              document.getElementById(`mode-${next}`)?.focus({ preventScroll: true });
            }}
          >
            {title}
          </button>
        ))}
      </div>
      <div className="tools">
        <button type="button" className="icon-button" aria-label="Undo" title="Undo" disabled={!canUndo} onClick={undo}>
          <Undo2 size={22} strokeWidth={2.25} aria-hidden />
        </button>
        <button type="button" className="icon-button" aria-label="Redo" title="Redo" disabled={!canRedo} onClick={redo}>
          <Redo2 size={22} strokeWidth={2.25} aria-hidden />
        </button>
        <button type="button" className="icon-button" aria-label="New" title="New" disabled={untouched} onClick={startNew}>
          <FilePlus2 size={22} strokeWidth={2.25} aria-hidden />
          <span className="tool-word">New</span>
        </button>
        <button type="button" className="icon-button" aria-label="Saved designs" title="Saved designs" onClick={() => setDialog("saved")}>
          <Bookmark size={22} strokeWidth={2.25} aria-hidden />
          <span className="tool-word">Saved</span>
          {saved ? (
            <span className="count" data-user-content="">
              {saved}
            </span>
          ) : null}
        </button>
      </div>
    </div>
  );
}
