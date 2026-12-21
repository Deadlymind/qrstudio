"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCopy,
  Download,
  Info,
  Loader2,
  Save,
  ScanLine,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { MAX_SIZE, MIN_SIZE, SIZE_PRESETS, type MatrixInfo, type QRDesign } from "@/lib/qr/design";
import { downloadBlob, renderBlob, type ExportFormat } from "@/lib/qr/render";
import type { ScanIssue } from "@/lib/qr/scannability";
import type { VerifyStatus } from "@/lib/qr/verify";
import { Segmented } from "./controls";

const FORMATS: { value: ExportFormat; label: string; title: string }[] = [
  { value: "png", label: "PNG", title: "Best for screens and most uses" },
  { value: "svg", label: "SVG", title: "Vector — infinitely scalable, ideal for print" },
  { value: "jpeg", label: "JPEG", title: "Small files, no transparency" },
  { value: "webp", label: "WebP", title: "Modern web format" },
];

export function PreviewPanel({
  payload,
  emptyReason,
  design,
  matrix,
  issues,
  verify,
  fileBase,
  onPatch,
  onSave,
  editingName,
  image,
}: {
  payload: string | null;
  emptyReason: string | null;
  design: QRDesign;
  matrix: MatrixInfo | null;
  issues: ScanIssue[];
  verify: VerifyStatus;
  fileBase: string;
  onPatch: (patch: Partial<QRDesign>) => void;
  onSave: () => void;
  editingName: string | null;
  image: { url: string | null; error: string | null };
}) {
  const { url, error } = image;
  const [format, setFormat] = useState<ExportFormat>("png");
  const [sizeDraft, setSizeDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState<"download" | "copy" | null>(null);
  const ready = Boolean(payload && matrix);

  const sizeShown = sizeDraft ?? String(design.size);
  const commitSize = (raw: string) => {
    const n = Math.round(Number(raw));
    if (!Number.isFinite(n) || n <= 0) {
      setSizeDraft(null);
      return;
    }
    const clamped = Math.min(MAX_SIZE, Math.max(MIN_SIZE, n));
    if (clamped !== n) toast.info(`Size must be between ${MIN_SIZE} and ${MAX_SIZE}px.`);
    onPatch({ size: clamped });
    setSizeDraft(null);
  };

  const warnIfUnverified = () => {
    if (verify === "fail") {
      toast.warning("Heads up: our scan check couldn't read this design.", {
        description: "Test it with your phone before printing, or apply the suggested fixes.",
      });
    }
  };

  async function handleDownload() {
    if (!payload) return;
    setBusy("download");
    try {
      const blob = await renderBlob(payload, design, format);
      downloadBlob(
        blob,
        format === "svg" ? `${fileBase}.svg` : `${fileBase}-${design.size}px.${format === "jpeg" ? "jpg" : format}`,
      );
      toast.success(`Downloaded ${format.toUpperCase()}`, {
        description:
          format === "svg" ? "Vector file — scales to any size." : `${design.size} × ${design.size} px`,
      });
      warnIfUnverified();
    } catch (e) {
      toast.error("Export failed", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setBusy(null);
    }
  }

  async function handleCopy() {
    if (!payload) return;
    if (typeof ClipboardItem === "undefined" || !navigator.clipboard?.write) {
      toast.error("Your browser can't copy images. Download the PNG instead.");
      return;
    }
    setBusy("copy");
    try {
      // Passing a promise keeps Safari's user-gesture requirement happy.
      const blobPromise = renderBlob(payload, design, "png");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blobPromise })]);
      toast.success("Copied to clipboard", { description: "Paste it into any document or chat." });
      warnIfUnverified();
    } catch {
      toast.error("Couldn't copy the image. Try downloading instead.");
    } finally {
      setBusy(null);
    }
  }

  const modulePx = matrix ? design.size / (matrix.moduleCount + 2 * design.quietZone) : 0;
  const bgCss =
    design.transparentBackground || !url
      ? undefined
      : design.background.mode === "solid"
        ? design.background.color
        : `linear-gradient(135deg, ${design.background.color}, ${design.background.color2})`;

  return (
    <div className="overflow-hidden rounded-3xl border bg-card shadow-xl shadow-black/[0.03] dark:shadow-black/40">
      {/* Stage */}
      <div className="bg-dot-grid relative flex items-center justify-center bg-muted/40 px-6 pt-10 pb-8 sm:px-10">
        <div className="absolute top-3 left-3 flex items-center gap-2">
          <Badge variant="secondary" className="gap-1 font-mono text-[10px]">
            LIVE
            <span className="relative flex size-1.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-75" />
              <span className="relative inline-flex size-1.5 rounded-full bg-success" />
            </span>
          </Badge>
          {editingName && (
            <Badge variant="outline" className="max-w-40 truncate text-[10px]">
              Editing · <bdi translate="no">{editingName}</bdi>
            </Badge>
          )}
        </div>
        <div className="absolute top-3 right-3">
          <VerifyBadge status={ready ? verify : "idle"} />
        </div>

        <div
          className={cn(
            "relative aspect-square w-full max-w-[340px] overflow-hidden rounded-2xl shadow-2xl ring-1 shadow-black/10 ring-black/5 transition-all",
            design.transparentBackground && "bg-checker",
          )}
          style={{ background: bgCss }}
        >
          {url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={url}
              alt={payload ? "QR code preview" : ""}
              className={cn("size-full transition-opacity duration-300", !payload && "opacity-15 blur-[1px]")}
              draggable={false}
            />
          )}
          {!url && !emptyReason && <div className="size-full animate-pulse bg-muted" />}
          {(emptyReason || error) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/70 p-6 text-center backdrop-blur-sm">
              <ScanLine className="size-8 text-muted-foreground" />
              <p className="text-sm font-medium">{emptyReason ?? "Couldn't render this code"}</p>
              {error && !emptyReason && <p className="text-xs text-muted-foreground">{error}</p>}
            </div>
          )}
        </div>
      </div>

      {/* Issues */}
      {/* Also when the content is too long: that is exactly when its one-click fix is needed. */}
      {(ready || issues.some((i) => i.id === "too-long")) && issues.length > 0 && (
        <ul className="space-y-2 border-t px-4 py-4 sm:px-5" aria-label="Scannability tips">
          {issues.map((issue) => (
            <IssueRow key={issue.id} issue={issue} onFix={onPatch} />
          ))}
        </ul>
      )}

      {/* Export */}
      <div className="space-y-4 border-t px-4 py-5 sm:px-5">
        {/* Side by side needs about 325px; on a narrower card the size goes
            under the format instead of being cut off at the card's edge. */}
        <div className="grid grid-cols-1 items-end gap-3 min-[400px]:grid-cols-[1fr_auto]">
          <div className="space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">Format</span>
            <Segmented
              ariaLabel="Export format"
              value={format}
              onChange={setFormat}
              options={FORMATS}
              size="md"
            />
          </div>
          <div className="w-28 space-y-1.5">
            <label htmlFor="export-size" className="text-xs font-medium text-muted-foreground">
              Size (px)
            </label>
            <Input
              id="export-size"
              type="number"
              inputMode="numeric"
              min={MIN_SIZE}
              max={MAX_SIZE}
              step={64}
              value={sizeShown}
              onChange={(e) => setSizeDraft(e.target.value)}
              onBlur={(e) => commitSize(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitSize((e.target as HTMLInputElement).value);
              }}
              className="h-9 font-mono"
              disabled={format === "svg"}
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {SIZE_PRESETS.map((s) => (
            <button
              key={s}
              type="button"
              disabled={format === "svg"}
              onClick={() => onPatch({ size: s })}
              className={cn(
                "rounded-md border px-2 py-1 font-mono text-[11px] transition-colors disabled:opacity-40",
                design.size === s
                  ? "border-primary bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s >= 1024 ? `${s / 1024}K` : s}
            </button>
          ))}
          <span className="ml-auto text-[11px] text-muted-foreground">
            {format === "svg"
              ? "Vector · any size"
              : matrix
                ? `${modulePx.toFixed(1)} px / module`
                : ""}
          </span>
        </div>

        <Button size="lg" className="h-11 w-full text-sm" onClick={handleDownload} disabled={!ready || busy !== null}>
          {busy === "download" ? <Loader2 className="animate-spin" /> : <Download />}
          Download {format.toUpperCase()}
        </Button>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" className="h-9" onClick={handleCopy} disabled={!ready || busy !== null}>
            {busy === "copy" ? <Loader2 className="animate-spin" /> : <ClipboardCopy />}
            Copy image
          </Button>
          <Button variant="outline" className="h-9" onClick={onSave} disabled={!ready}>
            <Save /> {editingName ? "Save changes" : "Save design"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function VerifyBadge({ status }: { status: VerifyStatus }) {
  if (status === "idle") return null;
  const map = {
    checking: {
      icon: <Loader2 className="size-3 animate-spin" />,
      text: "Checking…",
      cls: "text-muted-foreground",
    },
    pass: {
      icon: <CheckCircle2 className="size-3" />,
      text: "Scan check passed",
      cls: "border-success/30 bg-success/10 text-success",
    },
    fail: {
      icon: <XCircle className="size-3" />,
      text: "Scan check failed",
      cls: "border-destructive/30 bg-destructive/10 text-destructive",
    },
  }[status];
  return (
    <span
      role="status"
      title="We decode the rendered image with an independent QR reader, right in your browser."
      className={cn(
        "inline-flex items-center gap-1 rounded-full border bg-background/80 px-2 py-0.5 text-[11px] font-medium backdrop-blur",
        map.cls,
      )}
    >
      {map.icon}
      {map.text}
    </span>
  );
}

function IssueRow({ issue, onFix }: { issue: ScanIssue; onFix: (p: Partial<QRDesign>) => void }) {
  const Icon = issue.severity === "error" ? XCircle : issue.severity === "warning" ? AlertTriangle : Info;
  return (
    <li
      className={cn(
        "flex gap-3 rounded-xl border p-3",
        issue.severity === "error" && "border-destructive/30 bg-destructive/5",
        issue.severity === "warning" && "border-warning/40 bg-warning/5",
        issue.severity === "info" && "bg-muted/40",
      )}
    >
      <Icon
        className={cn(
          "mt-0.5 size-4 shrink-0",
          issue.severity === "error" && "text-destructive",
          issue.severity === "warning" && "text-warning",
          issue.severity === "info" && "text-muted-foreground",
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">{issue.title}</p>
        <p className="text-xs leading-relaxed text-muted-foreground">{issue.detail}</p>
      </div>
      {issue.fix && (
        <Button size="xs" variant="outline" className="shrink-0 self-start" onClick={() => onFix(issue.fix!.patch)}>
          {issue.fix.label}
        </Button>
      )}
    </li>
  );
}
