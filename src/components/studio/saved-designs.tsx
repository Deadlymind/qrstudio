"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { Copy, Download, FolderOpen, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { t } from "@/i18n";
import { useLocale } from "@/use-locale";
import { EmphasizedMessage, errorMessage, message, NamedMessage } from "./messages";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { CONTENT_TYPE_MAP, encodeContent, fitDesignName, summarizeContent } from "@/lib/qr/content";
import { downloadBlob, renderBlob } from "@/lib/qr/render";
import {
  deleteDesign,
  getDesignsSnapshot,
  getServerDesignsSnapshot,
  subscribeDesigns,
  upsertDesign,
  type SavedDesign,
} from "@/lib/storage";
import { CONTENT_ICONS } from "@/lib/qr/icons";

export function useSavedDesigns() {
  return useSyncExternalStore(subscribeDesigns, getDesignsSnapshot, getServerDesignsSnapshot);
}

export function SavedDesigns({
  activeId,
  onEdit,
  onDuplicate,
}: {
  activeId: string | null;
  onEdit: (d: SavedDesign) => void;
  onDuplicate: (d: SavedDesign) => void;
}) {
  const lang = useLocale();
  const dateFmt = useMemo(() => new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
  }), [lang]);
  const designs = useSavedDesigns();
  const [renaming, setRenaming] = useState<SavedDesign | null>(null);
  const [deleting, setDeleting] = useState<SavedDesign | null>(null);
  const [name, setName] = useState("");

  async function quickDownload(d: SavedDesign) {
    const { payload } = encodeContent(d.contentType, d.content);
    if (!payload) {
      toast.error(message("This design's content is incomplete. Open it to fix."));
      return;
    }
    try {
      const blob = await renderBlob(payload, d.design, "png");
      downloadBlob(blob, `${slug(d.name)}-${d.design.size}px.png`);
    } catch {
      toast.error(message("Export failed."));
    }
  }

  return (
    <section id="saved" aria-labelledby="saved-title" className="scroll-mt-24">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="saved-title" className="text-2xl font-semibold tracking-tight">
            Saved designs
          </h2>
          <p className="text-sm text-muted-foreground">
            Stored only in this browser. Open one to keep editing, or duplicate it as a starting point.
          </p>
        </div>
        {designs.length > 0 && (
          <Badge variant="secondary" className="font-mono" translate="no">
            {t("{count} saved", { count: designs.length.toLocaleString(lang) })}
          </Badge>
        )}
      </div>

      {designs.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-muted/20 px-6 py-12 text-center">
          <FolderOpen className="size-8 text-muted-foreground" />
          <p className="text-sm font-medium">No saved designs yet</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            <EmphasizedMessage
              text="Press Save design under the preview to keep a design here for later."
              phrase="Save design"
            />
          </p>
        </div>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {designs.map((d) => {
            const Icon = CONTENT_ICONS[d.contentType];
            return (
              <li
                key={d.id}
                className={`group relative overflow-hidden rounded-2xl border bg-card transition-shadow hover:shadow-lg ${
                  activeId === d.id ? "ring-2 ring-primary/40" : ""
                }`}
              >
                <button
                  type="button"
                  onClick={() => onEdit(d)}
                  className="block w-full bg-muted/40 p-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                  translate="no"
                  aria-label={t("Open {name}", { name: d.name })}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={d.thumbnail}
                    alt=""
                    className="mx-auto aspect-square w-full max-w-36 rounded-lg shadow-sm"
                    draggable={false}
                  />
                </button>
                <div className="flex items-start gap-2 p-3">
                  <div className="min-w-0 flex-1">
                    <p dir="auto" className="truncate text-sm font-medium" title={d.name} translate="no">
                      {d.name}
                    </p>
                    <p translate="no" className="flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
                      <Icon className="size-3 shrink-0" />
                      {t(CONTENT_TYPE_MAP[d.contentType]?.label ?? "QR code")} · <bdi>{dateFmt.format(d.updatedAt)}</bdi>
                    </p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={<Button translate="no" variant="ghost" size="icon-sm" aria-label={t("Actions for {name}", { name: d.name })} />}
                    >
                      <MoreHorizontal />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-44 max-w-[min(90vw,20rem)]">
                      <DropdownMenuItem onClick={() => onEdit(d)}>
                        <FolderOpen /> Open & edit
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => onDuplicate(d)}>
                        <Copy /> Duplicate
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => {
                          setName(d.name);
                          setRenaming(d);
                        }}
                      >
                        <Pencil /> Rename
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={() => quickDownload(d)}>
                        <Download /> Download PNG
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem variant="destructive" onClick={() => setDeleting(d)}>
                        <Trash2 /> Delete
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Dialog open={renaming !== null} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!renaming) return;
              const trimmed = fitDesignName(name.trim() || summarizeContent(renaming.contentType, renaming.content, t));
              try {
                upsertDesign({ ...renaming, name: trimmed, updatedAt: Date.now() });
              } catch (err) {
                toast.error(errorMessage(err, "Couldn't save."));
                return;
              }
              setRenaming(null);
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>Rename design</DialogTitle>
            </DialogHeader>
            <Input dir="auto" translate="no" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus aria-label={t("Design name")} />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRenaming(null)}>
                Cancel
              </Button>
              <Button type="submit">Rename</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="break-words">
              <NamedMessage text="Delete “{name}”?" name={deleting?.name ?? ""} />
            </DialogTitle>
            <DialogDescription>
              This removes the design from this browser. QR codes you already downloaded or printed keep working —
              static codes never expire.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (!deleting) return;
                try {
                  deleteDesign(deleting.id);
                } catch (e) {
                  toast.error(errorMessage(e, "Couldn't delete the design."));
                  return;
                }
                toast.success(message("Design deleted"));
                setDeleting(null);
              }}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function slug(s: string) {
  // Keep international names in exports. Strip path separators and punctuation.
  const safe = s.normalize("NFC").toLowerCase().replace(/^https?:\/\//, "")
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "");
  const fallback = t("QR code").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
  return Array.from(safe).slice(0, 40).join("") || fallback || "qrcode";
}
