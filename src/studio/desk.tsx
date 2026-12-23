"use client";
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { FormatError, imageOf, logoPicture, makeLogo, mimeOf, scenePicture, sceneSvgFile, sizesOf } from "@/draw/canvas";
import { textOf } from "@/files/csv";
import { namer } from "@/files/zip";
import { locale, t } from "@/i18n";
import { copy, save, toast, useDraft, useHistory, useIntake } from "@/kit";
import { tableLanguage } from "@/many/rows";
import { CONTENT_TYPE_MAP, problemOf, summarizeContent, type ContentType, type ContentValues } from "@/qr/content";
import { DEFAULT_DESIGN, type QRDesign } from "@/qr/design";
import { readPayload } from "@/qr/payload";
import type { Picture } from "@/qr/raster";
import { SITE_CODE } from "@/site/site";
import { useLocale } from "@/use-locale";
import { ask } from "@/work/decoder";
import { keyOf, useReach, type Reach } from "./decoder";
import type { SavedDesign } from "./shelf";
import { isUntouched, newDoc, readDoc, show, withLogo, type Doc, type Shown } from "./state";
import { toTool } from "./to-tool";

export type Mode = "code" | "test" | "print" | "many";
export type Format = "png" | "svg" | "pdf" | "jpeg" | "webp";
export const formatNames: Record<Format, string> = { png: "PNG", svg: "SVG", pdf: "PDF", jpeg: "JPEG", webp: "WebP" };

type Edit = (change: (doc: Doc) => Doc, label?: string) => void;
type DeskValue = {
  /** Where this app lives, without "https://". */
  address: string;
  doc: Doc;
  edit: Edit;
  restyle: (patch: Partial<QRDesign>, label?: string) => void;
  shown: Shown;
  /** What to call it: the link, the network, the person. */
  name: string;
  reach: Reach;
  busy: boolean;
  mode: Mode;
  setMode: (mode: Mode) => void;
  format: Format;
  setFormat: (format: Format) => void;
  /** Null when a file can be made; otherwise what is missing. */
  missing: string | null;
  /** Says so to whoever asks for one all the same. */
  explain: () => void;
  making: boolean;
  makeFile: (format: Format) => Promise<File>;
  download: () => void;
  copyPicture: () => void;
  untouched: boolean;
  startNew: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  fill: (type: ContentType, values: ContentValues) => void;
  openSaved: (design: SavedDesign) => void;
  pickLogo: () => void;
  takeLogo: (file: File) => void;
  pickCode: () => void;
  pickTable: () => void;
  /** A table that came in as a file, for the "many" mode. */
  table: { name: string; text: string; at: number } | null;
  dialog: "saved" | "full" | null;
  setDialog: (dialog: "saved" | "full" | null) => void;
  /** Shows the code and nothing else, as large as the screen. */
  enlarge: () => void;
};

const DeskContext = createContext<DeskValue | null>(null);
export function useDesk(): DeskValue {
  const desk = use(DeskContext);
  if (!desk) throw new Error("useDesk belongs inside <Desk>");
  return desk;
}

const most = 20; // megabytes
const pictureTypes = ".png,.jpg,.jpeg,.webp,.gif,.svg,.avif,.bmp";
const tableTypes = ".csv,.tsv,.txt";
const isTable = (file: File) => /\.(csv|tsv|txt)$/i.test(file.name) || /^text\/(csv|tab-separated-values|plain)$/.test(file.type);

/** What a decoder finds in a picture, or null. */
const readPicture = async (file: File): Promise<string | null> => {
  const pictures: Picture[] = sizesOf(await imageOf(file));
  return new Promise((resolve) => {
    ask("read", { kind: "read", pictures }, (news) => {
      if (news.kind === "found") resolve(news.text);
      if (news.kind === "done") resolve(null);
    });
  });
};

export function Desk({ address, first, children }: { address: string; first: Reach; children: ReactNode }) {
  useLocale();
  const history = useHistory<Doc>(newDoc);
  const { value: doc, set, reset } = history;
  const { type, contents, design } = doc;
  const shown = useMemo(() => show({ type, contents, design }, SITE_CODE), [type, contents, design]);
  const [start] = useState(() => ({ key: keyOf(SITE_CODE, DEFAULT_DESIGN), reach: first }));
  const { reach, busy } = useReach(shown.content, design, start);
  const [mode, setTab] = useState<Mode>("code");
  const setMode = useCallback((next: Mode) => {
    setTab(next);
    // The address says which tab is open, so that a reload in the middle of the work comes back to it.
    const wanted = next === "code" ? "" : `#${next}`;
    if (location.hash !== wanted) window.history.replaceState(null, "", location.pathname + location.search + wanted);
  }, []);
  const [format, setFormat] = useState<Format>("png");
  const [making, setMaking] = useState(false);
  const [dialog, setDialog] = useState<DeskValue["dialog"]>(null);
  const [table, setTable] = useState<DeskValue["table"]>(null);
  const untouched = useMemo(() => isUntouched(doc), [doc]);

  const opened = useRef(false);
  const draft = useDraft<Doc>(
    "studio",
    untouched ? null : doc,
    (stored) => {
      // What comes later has been asked for: the version of another tab, or the way back from it.
      if (opened.current) set(readDoc(stored));
      // Whoever types before the draft is there means what they type.
      else if (untouched) reset(readDoc(stored));
      opened.current = true;
    },
    2,
  );
  const { ready, savedAt, forget } = draft;
  useEffect(() => {
    // What has been wiped out or taken back must not return with the next visit.
    if (ready && untouched && savedAt !== null) void forget();
  }, [ready, untouched, savedAt, forget]);
  // For what takes a while, like reading a picture: the document as it is by then.
  const latest = useRef(doc);
  useEffect(() => {
    latest.current = doc;
  }, [doc]);

  const edit: Edit = set;
  const restyle = useCallback<DeskValue["restyle"]>((patch, label) => set((now) => ({ ...now, design: { ...now.design, ...patch } }), label), [set]);
  const name = shown.state === "own" || shown.state === "example" ? "QRStudio" : summarizeContent(type, contents[type], t);

  /* ------------------------------- files in ------------------------------ */

  const wish = useRef<"logo" | "code" | "table" | null>(null);
  const fill = useCallback<DeskValue["fill"]>((kind, values) => set((now) => ({ ...now, type: kind, contents: { ...now.contents, [kind]: { ...CONTENT_TYPE_MAP[kind].defaults, ...values } }, saved: null })), [set]);

  const addLogo = async (file: File) => {
    if (file.size > most * 1e6) return void toast.error(t("That picture is larger than {size} MB.", { size: most }));
    try {
      const { logo, shape } = await makeLogo(file);
      const { logo: old, logoShape, logoSize, errorCorrection } = latest.current.design;
      const patch = withLogo(latest.current, logo, shape, SITE_CODE);
      restyle(patch);
      toast.success(t("Logo added"), {
        id: "logo",
        description: patch.errorCorrection === errorCorrection ? undefined : t(patch.errorCorrection === "H" ? "Error correction was raised to H to keep the code readable." : "Error correction was raised to Q to keep the code readable."),
        action: { label: t("Undo"), onClick: () => restyle({ logo: old, logoShape, logoSize, errorCorrection }) },
      });
    } catch {
      toast.error(t("Couldn't read that image."), { description: t("Use a PNG, JPG, WebP, GIF or SVG image.") });
    }
  };

  const takeText = (text: string) => {
    const found = readPayload(text);
    const before = latest.current;
    fill(found.type, found.values);
    setMode("code");
    // A link or a text also stands in the big field at the top.
    if (window.scrollY > 200 || (found.type !== "url" && found.type !== "text")) toTool();
    toast.success(t("Read the code"), {
      id: "code",
      description: found.exact ? t("Its content is in the fields. Give it a new look, the content stays the same.") : t("Its content is in the fields. The new code says the same in slightly different characters."),
      action: { label: t("Undo"), onClick: () => set(before) },
    });
  };

  const takeFiles = async (files: File[], picked: boolean) => {
    const wanted = picked ? wish.current : null;
    wish.current = null;
    const [file] = files;
    if (isTable(file)) {
      if (file.size > 5e6) return void toast.error(t("That table is larger than {size} MB.", { size: 5 }));
      const text = await file.arrayBuffer().then((bytes) => textOf(bytes, tableLanguage(locale()).split("-")[0]), () => null);
      if (text === null) return void toast.error(t("Couldn't read that file."), { description: t("It may be open in another program. Close it there and try again.") });
      setTable({ name: file.name, text, at: Date.now() });
      setMode("many");
      toTool();
      return;
    }
    if (wanted === "logo") return void (await addLogo(file));
    toast.info(t("Looking for a code in the picture…"), { id: "code" });
    const text = await readPicture(file).catch(() => undefined);
    // Whatever it calls itself, it is no picture.
    if (text === undefined) return void toast.error(t("Couldn't read that image."), { id: "code", description: t("Use a PNG, JPG, WebP, GIF or SVG image.") });
    if (text) return takeText(text);
    toast.dismiss("code");
    // A picture without a code that nobody asked to be read can only be meant as a logo.
    if (wanted !== "code") return void (await addLogo(file));
    toast.error(t("No code found in this picture"), { id: "code", description: t("Cut it out closer, or take the photograph straight on and in better light.") });
  };

  const intake = useIntake({
    accept: `${pictureTypes},${tableTypes},image/*,text/csv`,
    dropText: t("Drop a picture of a code, a logo or a table"),
    onFiles: (files, how) => void takeFiles(files, how === "picked"),
  });
  const { pick } = intake;
  const pickFor = useCallback(
    (what: "logo" | "code" | "table") => {
      wish.current = what;
      pick();
    },
    [pick],
  );

  /* ------------------------------- files out ------------------------------ */

  const { scene, state } = shown;
  const missing =
    state === "ready" || state === "own"
      ? null
      : state === "example"
        ? t("This is an example. Fill in the fields to make your own.")
        : state === "too-long"
          ? t("Too much content for one QR code")
          : (problemOf(type, shown.result, t) ?? t("Fix the highlighted fields"));

  const explain = () => {
    if (missing) (state === "example" ? toast.info : toast.error)(missing, { id: "missing" });
  };
  // What it said is not true any more.
  useEffect(() => toast.dismiss("missing"), [missing]);

  const makeFile = async (wanted: Format): Promise<File> => {
    if (!scene || missing) throw new Error(missing ?? "");
    const title = state === "own" ? "QRStudio" : name;
    let blob: Blob;
    if (wanted === "svg") blob = sceneSvgFile(scene, design.size, title);
    else if (wanted === "pdf") {
      const { pagesToPdf } = await import("@/files/pdf");
      const logo = scene.logo ? await logoPicture(scene.logo.src, 512) : null;
      blob = await pagesToPdf([{ width: doc.width, height: doc.width, items: [{ kind: "code", scene, x: 0, y: 0, size: doc.width }] }], title, logo);
    } else blob = await scenePicture(scene, wanted, design.size, doc.width / 1000);
    return new File([blob], namer()(state === "own" ? "qrstudio" : name, wanted === "jpeg" ? "jpg" : wanted, "qr-code"), { type: mimeOf[wanted] });
  };

  const trouble = (error: unknown) => {
    if (error instanceof FormatError) toast.error(t("This browser cannot write {format} pictures.", { format: formatNames[error.message as Format] }), { description: t("Choose PNG, which every program can open.") });
    else toast.error(t("Export failed."), { description: t("Try a smaller size, or SVG, which has no size limit.") });
  };

  const download = () => {
    if (making) return;
    if (missing) return explain();
    setMaking(true);
    makeFile(format)
      .then((file) => save(file, file.name, { next: ["cardcraft", "signaturestudio", "pdfkit"] }))
      .catch(trouble)
      .finally(() => setMaking(false));
  };

  const copyPicture = () => {
    if (missing) return explain();
    // The clipboard only takes PNG, and wants the promise during the click.
    void copy(
      makeFile("png").then((file) => file.slice(0, file.size, "image/png")),
      t("Copied the picture. Paste it into any document or chat."),
    );
  };

  const startNew = () => {
    set(newDoc());
    setMode("code");
    toast.info(t("Started a new code"), { id: "code", action: { label: t("Undo"), onClick: () => set(doc) } });
  };

  const openSaved = (saved: SavedDesign) => {
    const before = doc;
    set((now) => ({
      ...now,
      type: saved.contentType,
      contents: { ...now.contents, [saved.contentType]: saved.content },
      design: saved.design,
      saved: { id: saved.id, name: saved.name },
    }));
    setMode("code");
    setDialog(null);
    // It takes the place of what was there, which may have been worth keeping.
    toast.info(t("Opened {name}", { name: saved.name || summarizeContent(saved.contentType, saved.content, t) }), { id: "code", action: { label: t("Undo"), onClick: () => set(before) } });
  };

  const value: DeskValue = {
    address,
    doc,
    edit,
    restyle,
    shown,
    name,
    reach,
    busy,
    mode,
    setMode,
    format,
    setFormat,
    missing,
    explain,
    making,
    makeFile,
    download,
    copyPicture,
    untouched,
    startNew,
    undo: history.undo,
    redo: history.redo,
    canUndo: history.canUndo,
    canRedo: history.canRedo,
    fill,
    openSaved,
    pickLogo: () => pickFor("logo"),
    takeLogo: (file) => void addLogo(file),
    pickCode: () => pickFor("code"),
    pickTable: () => pickFor("table"),
    table,
    dialog,
    setDialog,
    enlarge: () => (missing ? explain() : setDialog("full")),
  };
  return (
    <DeskContext value={value}>
      {intake.field}
      {children}
    </DeskContext>
  );
}
