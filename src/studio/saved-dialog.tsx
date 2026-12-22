"use client";
import { Copy, Download, FolderOpen, Pencil, Trash2, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { SceneArt } from "@/draw/scene-art";
import { mimeOf, scenePicture } from "@/draw/canvas";
import { namer } from "@/files/zip";
import { locale, t } from "@/i18n";
import { save, toast } from "@/kit";
import { CONTENT_TYPE_MAP, encodeContent, fitDesignName, summarizeContent } from "@/qr/content";
import { encode } from "@/qr/encode";
import { buildScene } from "@/qr/scene";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { dropDesign, keepDesign, newId, StorageFullError, useSavedDesigns, type SavedDesign } from "./saved";

/** Runs a change to the saved designs and says what went wrong if it did. */
const attempt = (work: () => void): boolean => {
  try {
    work();
    return true;
  } catch (error) {
    toast.error(t("Couldn't save the design."), { description: error instanceof StorageFullError ? t("Browser storage is full. Delete some saved designs or use a smaller logo.") : t("This browser does not let the page keep anything.") });
    return false;
  }
};

export function SavedDialog() {
  useLocale();
  const { dialog, setDialog } = useDesk();
  const box = useRef<HTMLDialogElement>(null);
  const open = dialog === "saved";
  useEffect(() => {
    const element = box.current;
    if (open && !element?.open) element?.showModal();
    if (!open && element?.open) element.close();
  }, [open]);
  return (
    <dialog
      ref={box}
      className="saved"
      aria-labelledby="saved-title"
      onClose={() => (open ? setDialog(null) : undefined)}
      onClick={(event) => {
        if (event.target === event.currentTarget) setDialog(null);
      }}
    >
      {open ? <Contents close={() => setDialog(null)} /> : null}
    </dialog>
  );
}

function Contents({ close }: { close: () => void }) {
  const { doc, edit, name, missing } = useDesk();
  const list = useSavedDesigns();
  const id = useId();
  const [title, setTitle] = useState(() => doc.saved?.name ?? fitDesignName(name));
  const known = doc.saved && list.some((entry) => entry.id === doc.saved?.id) ? doc.saved : null;
  const keep = (asNew: boolean) => {
    const now = Date.now();
    const wanted = fitDesignName(title.trim()) || fitDesignName(name);
    const before = asNew ? undefined : list.find((entry) => entry.id === known?.id);
    const design: SavedDesign = {
      id: before?.id ?? newId(),
      name: wanted,
      createdAt: before?.createdAt ?? now,
      updatedAt: now,
      contentType: doc.type,
      content: doc.contents[doc.type],
      design: doc.design,
    };
    if (!attempt(() => keepDesign(design))) return;
    edit((current) => ({ ...current, saved: { id: design.id, name: wanted } }), "saved");
    toast.success(t(before ? "Changes saved" : "Design saved"), { id: "kept", description: t("It stays in this browser. Nothing is uploaded.") });
  };
  return (
    <>
      <header>
        <h2 id="saved-title">Saved designs</h2>
        <button type="button" className="icon-button" aria-label="Close" onClick={close}>
          <X size={24} strokeWidth={2.5} aria-hidden />
        </button>
      </header>
      <form
        className="saved-new"
        onSubmit={(event) => {
          event.preventDefault();
          if (!missing) keep(false);
        }}
      >
        <div className="field">
          <label htmlFor={id}>Name</label>
          <input id={id} type="text" maxLength={80} dir="auto" value={title} onChange={(event) => setTitle(event.currentTarget.value)} />
        </div>
        <button type="submit" className="btn" disabled={!!missing}>
          {known ? "Save changes" : "Save design"}
        </button>
        {known ? (
          <button type="button" className="btn-line" disabled={!!missing} onClick={() => keep(true)}>
            Save as new
          </button>
        ) : null}
        {missing ? (
          <p className="note" data-user-content="">
            {missing}
          </p>
        ) : null}
      </form>
      {list.length ? (
        <ul className="saved-list">
          {list.map((entry) => (
            <Entry key={entry.id} entry={entry} />
          ))}
        </ul>
      ) : (
        <p className="saved-none">Nothing saved yet. Give the code on the page a name, and you will find it here next time.</p>
      )}
      <footer>
        <p className="note">Saved designs live in this browser only. Clearing its data removes them.</p>
      </footer>
    </>
  );
}

function Entry({ entry }: { entry: SavedDesign }) {
  const { openSaved } = useDesk();
  const id = useId().replace(/[^\w-]/g, "");
  const [renaming, setRenaming] = useState<string | null>(null);
  const name = entry.name || summarizeContent(entry.contentType, entry.content, t);
  const scene = useMemo(() => {
    const { payload } = encodeContent(entry.contentType, entry.content);
    const code = payload ? encode(payload, entry.design.errorCorrection) : null;
    return code && buildScene(code, entry.design);
  }, [entry]);
  const rename = () => {
    const wanted = fitDesignName((renaming ?? "").trim());
    if (wanted && wanted !== entry.name) attempt(() => keepDesign({ ...entry, name: wanted, updatedAt: Date.now() }));
    setRenaming(null);
  };
  const remove = () => {
    if (!attempt(() => dropDesign(entry.id))) return;
    toast.info(t("Deleted {name}", { name }), { id: "dropped", action: { label: t("Undo"), onClick: () => attempt(() => keepDesign(entry)) } });
  };
  return (
    <li>
      <button type="button" className="saved-picture" onClick={() => openSaved(entry)} aria-label={t("Open {name}", { name })} data-user-content="" style={{ background: entry.design.transparentBackground ? "var(--paper)" : entry.design.background.color }}>
        {scene ? (
          <svg viewBox={`0 0 ${scene.size} ${scene.size}`} aria-hidden="true">
            <SceneArt scene={scene} id={`saved-${id}`} />
          </svg>
        ) : null}
      </button>
      <div className="saved-text">
        {renaming === null ? (
          <h3 data-user-content="" dir="auto">
            {name}
          </h3>
        ) : (
          <input
            type="text"
            aria-label="Design name"
            maxLength={80}
            dir="auto"
            autoFocus
            value={renaming}
            onFocus={(event) => event.currentTarget.select()}
            onChange={(event) => setRenaming(event.currentTarget.value)}
            onBlur={rename}
            onKeyDown={(event) => {
              if (event.key === "Enter") rename();
              if (event.key === "Escape") {
                event.preventDefault();
                setRenaming(null);
              }
            }}
          />
        )}
        <p>
          <span>{CONTENT_TYPE_MAP[entry.contentType].label}</span>
          {entry.updatedAt ? (
            <time dateTime={new Date(entry.updatedAt).toISOString()} data-user-content="">
              {new Date(entry.updatedAt).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" })}
            </time>
          ) : null}
        </p>
        <div className="saved-do">
          <button type="button" className="btn-text" onClick={() => openSaved(entry)}>
            <FolderOpen size={18} aria-hidden />
            Open
          </button>
          <button type="button" className="btn-text" onClick={() => setRenaming(name)}>
            <Pencil size={18} aria-hidden />
            Rename
          </button>
          <button
            type="button"
            className="btn-text"
            onClick={() => {
              const now = Date.now();
              attempt(() => keepDesign({ ...entry, id: newId(), name: fitDesignName(t("{name} (copy)", { name })), createdAt: now, updatedAt: now }));
            }}
          >
            <Copy size={18} aria-hidden />
            Duplicate
          </button>
          <button
            type="button"
            className="btn-text"
            disabled={!scene}
            onClick={() => {
              if (scene) void scenePicture(scene, "png", entry.design.size).then((blob) => save(new Blob([blob], { type: mimeOf.png }), namer()(name, "png", "qr-code")), () => toast.error(t("Export failed.")));
            }}
          >
            <Download size={18} aria-hidden />
            <span translate="no">PNG</span>
          </button>
          <button type="button" className="btn-text" onClick={remove}>
            <Trash2 size={18} aria-hidden />
            Delete
          </button>
        </div>
      </div>
    </li>
  );
}

