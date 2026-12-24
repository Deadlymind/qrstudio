"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useQRImage } from "@/hooks/use-qr-image";
import {
  CONTENT_TYPE_MAP,
  defaultContents,
  encodeContent,
  fitDesignName,
  summarizeContent,
  type ContentType,
  type ContentValues,
} from "@/lib/qr/content";
import {
  DEFAULT_DESIGN,
  applyTemplate,
  safeMatrixInfo,
  type DesignTemplate,
  type QRDesign,
} from "@/lib/qr/design";
import { renderThumbnail } from "@/lib/qr/render";
import { analyzeDesign, type ScanIssue } from "@/lib/qr/scannability";
import { verifyScannable, type VerifyStatus } from "@/lib/qr/verify";
import { newId, upsertDesign, type SavedDesign } from "@/lib/storage";
import { ContentForm, ContentTypePicker } from "./content-panel";
import { DesignPanel } from "./design-panel";
import { PreviewPanel } from "./preview-panel";
import { SavedDesigns, slug } from "./saved-designs";
import { errorMessage, message, NamedMessage } from "./messages";

// Use complete, field-specific instructions rather than interpolating a tab name.
const emptyHints: Record<ContentType, string> = {
  url: "Enter the website address",
  text: "Enter the text you want to share",
  wifi: "Enter the Wi-Fi network name",
  email: "Enter the recipient’s email address",
  phone: "Enter the number to call",
  sms: "Enter the recipient’s mobile number",
  whatsapp: "Enter the WhatsApp number with its country code",
  vcard: "Enter a name or company",
  geo: "Enter the latitude and longitude",
  event: "Enter the event title and dates",
};

interface Editing {
  id: string;
  name: string;
  createdAt: number;
}

export function Studio() {
  useLocale();
  const exampleUrl = t("https://example.com");
  const [contentType, setContentType] = useState<ContentType>("url");
  const [contents, setContents] = useState(defaultContents);
  // Keep demo ownership separate from the value. Even a pasted example URL
  // belongs to the user once they type it or reopen a saved design.
  const [demoUrl, setDemoUrl] = useState(true);
  const [design, setDesign] = useState<QRDesign>(DEFAULT_DESIGN);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [verifyResult, setVerifyResult] = useState<{ payload: string; design: QRDesign; ok: boolean } | null>(
    null,
  );
  const [lastPayload, setLastPayload] = useState<string>(exampleUrl);
  const studioRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [previewVisible, setPreviewVisible] = useState(true);

  const values = useMemo(
    () => contentType === "url" && demoUrl ? { url: exampleUrl } : contents[contentType],
    [contentType, contents, demoUrl, exampleUrl],
  );
  const summary = summarizeContent(contentType, values, t);
  const saveName = draftName ?? editing?.name ?? fitDesignName(summary, 60);
  const encoded = useMemo(() => encodeContent(contentType, values), [contentType, values]);
  const matrix = useMemo(
    () => (encoded.payload ? safeMatrixInfo(encoded.payload, design.errorCorrection) : null),
    [encoded.payload, design.errorCorrection],
  );
  const tooLong = Boolean(encoded.payload && !matrix);
  const payload = encoded.payload && matrix ? encoded.payload : null;
  const payloadBytes = useMemo(
    () => (encoded.payload ? new TextEncoder().encode(encoded.payload).length : 0),
    [encoded.payload],
  );

  // Keep showing the last valid code (faded) while the user types.
  if (payload && payload !== lastPayload) setLastPayload(payload);

  const issues = useMemo<ScanIssue[]>(() => {
    const list = analyzeDesign(design, matrix);
    if (tooLong) {
      list.unshift({
        id: "too-long",
        severity: "error",
        title: "Too much content",
        detail: "This doesn't fit in a QR code at the current error-correction level. Shorten it or lower the level.",
        fix: design.errorCorrection !== "L" ? { label: "Use level L", patch: { errorCorrection: "L" } } : undefined,
      });
    }
    return list;
  }, [design, matrix, tooLong]);

  const emptyReason = tooLong
    ? "Too much content for one QR code"
    : Object.keys(encoded.errors).length
      ? (Object.values(encoded.errors)[0] ?? "Fix the highlighted fields")
      : encoded.empty
        ? emptyHints[contentType]
        : null;

  const previewPayload = payload ?? lastPayload;
  const image = useQRImage(previewPayload, design, 640, 60);

  // Independent decode check, debounced. Until the result for the current
  // payload + design arrives, the status reads "checking".
  const verify: VerifyStatus = !payload
    ? "idle"
    : verifyResult && verifyResult.payload === payload && verifyResult.design === design
      ? verifyResult.ok
        ? "pass"
        : "fail"
      : "checking";
  useEffect(() => {
    if (!payload) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      let ok = false;
      try {
        ok = await verifyScannable(payload, design);
      } catch {
        ok = false;
      }
      if (!cancelled) setVerifyResult({ payload, design, ok });
    }, 450);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [payload, design]);

  // Mobile: show a floating mini preview when the main one scrolls away.
  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => setPreviewVisible(entries[entries.length - 1].isIntersecting), {
      threshold: 0.15,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const patchDesign = useCallback((patch: Partial<QRDesign>) => setDesign((d) => ({ ...d, ...patch })), []);
  const applyTpl = useCallback(
    (template: DesignTemplate) => {
      setDesign((d) => applyTemplate(d, template));
      toast.success(message(`Applied “${template.name}”`));
    },
    [],
  );
  const setValues = (v: ContentValues) => {
    if (contentType === "url") setDemoUrl(false);
    setContents((c) => ({ ...c, [contentType]: v }));
  };

  const scrollToStudio = () => studioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });

  function openDesign(d: SavedDesign) {
    if (d.contentType === "url") setDemoUrl(false);
    setContentType(d.contentType);
    setContents((c) => ({ ...c, [d.contentType]: { ...CONTENT_TYPE_MAP[d.contentType].defaults, ...d.content } }));
    setDesign({ ...DEFAULT_DESIGN, ...d.design });
    setEditing({ id: d.id, name: d.name, createdAt: d.createdAt });
    scrollToStudio();
    toast.info(<NamedMessage text="Editing “{name}”" name={d.name} />);
  }

  async function duplicateDesign(d: SavedDesign) {
    const now = Date.now();
    const copyLabel = "{name} (copy)";
    const available = 80 - t(copyLabel, { name: "" }).length;
    const name = t(copyLabel, { name: fitDesignName(d.name, available) });
    const copy: SavedDesign = { ...d, id: newId(), name, createdAt: now, updatedAt: now };
    try {
      upsertDesign(copy);
      openDesign(copy);
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't duplicate."));
    }
  }

  function startNew() {
    setEditing(null);
    setDemoUrl(true);
    setContents(defaultContents());
    setContentType("url");
    setDesign(DEFAULT_DESIGN);
    toast.info(message("Started a new design"));
  }

  function openSaveDialog() {
    setDraftName(null);
    setSaveOpen(true);
  }

  async function save(asNew: boolean, now: number) {
    if (!payload) return;
    const id = !asNew && editing ? editing.id : newId();
    const name = fitDesignName(saveName.trim() || summary);
    // Freeze the chosen example before rendering so a later edit wins the race.
    if (contentType === "url" && demoUrl) setValues(values);
    try {
      const thumbnail = await renderThumbnail(payload, design);
      upsertDesign({
        id,
        name,
        createdAt: !asNew && editing ? editing.createdAt : now,
        updatedAt: now,
        contentType,
        content: values,
        design,
        thumbnail,
      });
      setEditing({ id, name, createdAt: !asNew && editing ? editing.createdAt : now });
      setSaveOpen(false);
      toast.success(message(asNew || !editing ? "Design saved" : "Changes saved"), {
        description: message("Find it under Saved designs."),
        action: {
          label: message("View"),
          onClick: () => document.getElementById("saved")?.scrollIntoView({ behavior: "smooth" }),
        },
      });
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't save the design."));
    }
  }

  return (
    <div className="space-y-16">
      <div
        ref={studioRef}
        id="studio"
        className="grid scroll-mt-20 grid-cols-1 gap-6 [grid-template-areas:'content'_'preview'_'design'] lg:grid-cols-[minmax(0,1fr)_400px] lg:[grid-template-areas:'content_preview'_'design_preview'] xl:grid-cols-[minmax(0,1fr)_440px]"
      >
        {/* Content */}
        <section
          aria-labelledby="content-title"
          className="rounded-3xl border bg-card p-4 shadow-sm [grid-area:content] sm:p-6"
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="content-title" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <StepDot n={1} /> What should it open?
            </h2>
            {editing && (
              <Button variant="ghost" size="sm" onClick={startNew}>
                <Plus /> New
              </Button>
            )}
          </div>
          <ContentTypePicker value={contentType} onChange={setContentType} />
          <div className="mt-5">
            <ContentForm
              key={contentType}
              type={contentType}
              values={values}
              errors={encoded.errors}
              onChange={setValues}
            />
          </div>
        </section>

        {/* Design */}
        <section
          aria-labelledby="design-title"
          className="rounded-3xl border bg-card p-4 shadow-sm [grid-area:design] sm:p-6"
        >
          <h2 id="design-title" className="mb-4 flex items-center gap-2 text-lg font-semibold tracking-tight">
            <StepDot n={2} /> Make it yours
          </h2>
          <DesignPanel
            design={design}
            onChange={patchDesign}
            onApplyTemplate={applyTpl}
            matrix={matrix}
            payloadBytes={payloadBytes}
          />
        </section>

        {/* Preview */}
        <aside aria-label="Preview and export" className="[grid-area:preview]">
          <div ref={previewRef} className="lg:sticky lg:top-20">
            <PreviewPanel
              payload={payload}
              emptyReason={emptyReason}
              design={design}
              matrix={matrix}
              issues={issues}
              verify={verify}
              fileBase={`qr-${slug(summary)}`}
              onPatch={patchDesign}
              onSave={openSaveDialog}
              editingName={editing?.name ?? null}
              image={image}
            />
            <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[11px] text-muted-foreground">
              <Sparkles className="size-3" /> Generated on your device. Static codes never expire.
            </p>
          </div>
        </aside>
      </div>

      <SavedDesigns activeId={editing?.id ?? null} onEdit={openDesign} onDuplicate={duplicateDesign} />

      {/* Floating mini preview (mobile) */}
      {!previewVisible && image.url && (
        <button
          type="button"
          onClick={() => previewRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })}
          className="fixed end-4 bottom-4 z-40 size-20 overflow-hidden rounded-2xl border bg-white p-1 shadow-2xl ring-1 ring-black/5 transition-transform hover:scale-105 lg:hidden"
          aria-label="Scroll to preview"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.url} alt="" className="size-full" />
        </button>
      )}

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save(false, Date.now());
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>{editing ? "Save changes" : "Save design"}</DialogTitle>
              <DialogDescription>Saved in this browser only — nothing is uploaded.</DialogDescription>
            </DialogHeader>
            <div className="space-y-1.5">
              <Label htmlFor="save-name">Name</Label>
              <Input
                id="save-name"
                dir="auto"
                translate="no"
                value={saveName}
                onChange={(e) => setDraftName(e.target.value)}
                maxLength={80}
                autoFocus
              />
            </div>
            <DialogFooter>
              {editing && (
                <Button type="button" variant="outline" onClick={() => save(true, Date.now())}>
                  Save as new
                </Button>
              )}
              <Button type="submit">{editing ? "Update" : "Save"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function StepDot({ n }: { n: number }) {
  return (
    <span className="flex size-6 items-center justify-center rounded-full bg-primary/10 font-mono text-xs font-semibold text-primary">
      {n}
    </span>
  );
}
