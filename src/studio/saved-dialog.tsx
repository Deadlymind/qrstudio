"use client";
import { Check, Copy, Download, FolderOpen, Pencil, Trash2, X } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { SceneArt } from "@/draw/scene-art";
import { mimeOf, scenePicture } from "@/draw/canvas";
import { namer } from "@/files/zip";
import { locale, t } from "@/i18n";
import { save } from "@/kit";
import { CONTENT_TYPE_MAP, encodeContent, fitDesignName, summarizeContent } from "@/qr/content";
import { encode } from "@/qr/encode";
import { buildScene } from "@/qr/scene";
import { useLocale } from "@/use-locale";
import { useDesk } from "./desk";
import { dropDesign, keepDesign, StorageFullError, useSavedDesigns } from "./saved";
import { newestFirst, versionOf, type SavedDesign } from "./shelf";

/** What went wrong with a change to the saved designs, if something did. */
const troubleWith = (change: Promise<void>): Promise<string | null> =>
  change.then(
    () => null,
    (error: unknown) => {
      const why = error instanceof StorageFullError ? t("Browser storage is full. Delete some saved designs or use a smaller logo.") : t("This browser does not let the page keep anything.");
      return `${t("Couldn't save the design.")} ${why}`;
    },
  );

const nameOf = (entry: SavedDesign): string => entry.name || summarizeContent(entry.contentType, entry.content, t);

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

/** Only the latest is shown, at the form or at the design it is about. */
type News = { at: string; good: boolean; text: string };
const form = "form";

/** What has just happened. It stands where it happened, because nothing outside an open dialog can be reached. */
function Told({ news, at }: { news: News | null; at: string }) {
  const mine = news?.at === at ? news : null;
  return (
    <p className="saved-news" role="status" data-user-content="">
      {mine ? mine.good ? <Check size={20} strokeWidth={4} aria-hidden /> : <span className="hazard" aria-hidden="true" /> : null}
      {mine?.text}
    </p>
  );
}

function Contents({ close }: { close: () => void }) {
  const { doc, edit, name, missing } = useDesk();
  const list = useSavedDesigns();
  const id = useId();
  const [title, setTitle] = useState(() => doc.saved?.name ?? fitDesignName(name));
  const [news, setNews] = useState<News | null>(null);
  // Deleted ones keep their place until the dialog closes, with a way back.
  const [dropped, setDropped] = useState<readonly SavedDesign[]>([]);
  const [returned, setReturned] = useState<string | null>(null);
  const tell = (at: string, wrong: string | null, text?: string) => setNews(wrong ? { at, good: false, text: wrong } : text ? { at, good: true, text } : null);
  const gone = dropped.filter((entry) => !list.some((each) => each.id === entry.id));
  const shown = gone.length ? [...list, ...gone].sort(newestFirst) : list;
  const known = doc.saved && list.some((entry) => entry.id === doc.saved?.id) ? doc.saved : null;
  const busy = useRef(false);
  const keep = async (asNew: boolean) => {
    if (busy.current) return;
    busy.current = true;
    const wanted = fitDesignName(title.trim()) || fitDesignName(name);
    const before = asNew ? undefined : list.find((entry) => entry.id === known?.id);
    const design = versionOf({ name: wanted, contentType: doc.type, content: doc.contents[doc.type], design: doc.design }, before);
    const wrong = await troubleWith(keepDesign(design));
    busy.current = false;
    tell(form, wrong, t(before ? "Changes saved" : "Design saved"));
    if (!wrong) edit((current) => ({ ...current, saved: { id: design.id, name: wanted } }), "saved");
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
          if (!missing) void keep(false);
        }}
      >
        <div className="field">
          <label htmlFor={id}>Name</label>
          <input
            id={id}
            type="text"
            maxLength={80}
            dir="auto"
            value={title}
            onChange={(event) => {
              setTitle(event.currentTarget.value);
              setNews(null);
            }}
          />
        </div>
        <button type="submit" className="btn" disabled={!!missing} aria-describedby={missing ? `${id}-why` : undefined}>
          {known ? "Save changes" : "Save design"}
        </button>
        {known ? (
          <button type="button" className="btn-line" disabled={!!missing} onClick={() => void keep(true)}>
            Save as new
          </button>
        ) : null}
        {missing ? (
          <p className="note saved-news" id={`${id}-why`} data-user-content="">
            {missing}
          </p>
        ) : null}
        <Told news={news} at={form} />
      </form>
      {shown.length ? (
        <ul className="saved-list">
          {shown.map((entry) =>
            gone.includes(entry) ? (
              <li key={entry.id} className="saved-gone">
                <p id={`${id}-${entry.id}`} data-user-content="">
                  {t("Deleted {name}", { name: nameOf(entry) })}
                </p>
                <button
                  type="button"
                  className="btn-line"
                  aria-describedby={`${id}-${entry.id}`}
                  autoFocus
                  onClick={() => {
                    setReturned(entry.id);
                    void troubleWith(keepDesign(entry)).then((wrong) => tell(form, wrong));
                  }}
                >
                  Undo
                </button>
              </li>
            ) : (
              <Entry
                key={entry.id}
                entry={entry}
                returned={returned === entry.id}
                news={news}
                tell={(wrong, text) => tell(entry.id, wrong, text)}
                drop={() => {
                  setDropped([...dropped.filter(({ id }) => id !== entry.id), entry]);
                  void troubleWith(dropDesign(entry.id)).then((wrong) => tell(form, wrong));
                }}
              />
            ),
          )}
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

function Entry({
  entry,
  returned,
  news,
  tell,
  drop,
}: {
  entry: SavedDesign;
  /** Just back from being deleted, so the focus goes on from here. */
  returned: boolean;
  news: News | null;
  /** Says what went wrong, or else what was done. */
  tell: (wrong: string | null, text?: string) => void;
  drop: () => void;
}) {
  const { openSaved } = useDesk();
  const id = useId().replace(/[^\w-]/g, "");
  const [renaming, setRenaming] = useState<string | null>(null);
  const name = nameOf(entry);
  const scene = useMemo(() => {
    const { payload } = encodeContent(entry.contentType, entry.content);
    const code = payload ? encode(payload, entry.design.errorCorrection) : null;
    return code && buildScene(code, entry.design);
  }, [entry]);
  const rename = () => {
    const wanted = fitDesignName((renaming ?? "").trim());
    if (wanted && wanted !== entry.name) void troubleWith(keepDesign(versionOf({ ...entry, name: wanted }, entry))).then((wrong) => tell(wrong));
    setRenaming(null);
  };
  const duplicate = () => {
    const copied = fitDesignName(t("{name} (copy)", { name }));
    void troubleWith(keepDesign(versionOf({ ...entry, name: copied }))).then((wrong) => tell(wrong, t("Saved {name}", { name: copied })));
  };
  const picture = () => {
    if (!scene) return;
    const file = namer()(name, "png", "qr-code");
    scenePicture(scene, "png", entry.design.size).then(
      (blob) => {
        save(new Blob([blob], { type: mimeOf.png }), file, { quiet: true });
        tell(null, t("Saved {name}", { name: file }));
      },
      () => tell(t("Export failed.")),
    );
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
        <p className="saved-about">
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
          <button type="button" className="btn-text" onClick={duplicate}>
            <Copy size={18} aria-hidden />
            Duplicate
          </button>
          <button type="button" className="btn-text" disabled={!scene} onClick={picture}>
            <Download size={18} aria-hidden />
            <span translate="no">PNG</span>
          </button>
          <button type="button" className="btn-text" autoFocus={returned} onClick={drop}>
            <Trash2 size={18} aria-hidden />
            Delete
          </button>
        </div>
        {scene ? null : <p className="note">This design&apos;s content is incomplete. Open it to fix.</p>}
        <Told news={news} at={entry.id} />
      </div>
    </li>
  );
}
