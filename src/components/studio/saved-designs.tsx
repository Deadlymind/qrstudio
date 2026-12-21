"use client";

import { useState, useSyncExternalStore } from "react";
import { Copy, Download, FolderOpen, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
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
import { CONTENT_TYPE_MAP, encodeContent, summarizeContent } from "@/lib/qr/content";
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

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });

export function SavedDesigns({
  activeId,
  onEdit,
  onDuplicate,
}: {
  activeId: string | null;
  onEdit: (d: SavedDesign) => void;
  onDuplicate: (d: SavedDesign) => void;
}) {
  const designs = useSavedDesigns();
  const [renaming, setRenaming] = useState<SavedDesign | null>(null);
  const [deleting, setDeleting] = useState<SavedDesign | null>(null);
  const [name, setName] = useState("");

  async function quickDownload(d: SavedDesign) {
    const { payload } = encodeContent(d.contentType, d.content);
    if (!payload) {
      toast.error("This design's content is incomplete. Open it to fix.");
      return;
    }
    try {
      const blob = await renderBlob(payload, d.design, "png");
      downloadBlob(blob, `${slug(d.name)}-${d.design.size}px.png`);
    } catch {
      toast.error("Export failed.");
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
          <Badge variant="secondary" className="font-mono">
            {designs.length} saved
          </Badge>
        )}
      </div>

      {designs.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed bg-muted/20 px-6 py-12 text-center">
          <FolderOpen className="size-8 text-muted-foreground" />
          <p className="text-sm font-medium">No saved designs yet</p>
          <p className="max-w-sm text-xs text-muted-foreground">
            Press <strong>Save design</strong> under the preview to keep a design here for later.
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
                  aria-label={`Open ${d.name}`}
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
                    <p className="truncate text-sm font-medium" title={d.name} translate="no">
                      {d.name}
                    </p>
                    <p className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                      <Icon className="size-3 shrink-0" />
                      {CONTENT_TYPE_MAP[d.contentType]?.label} · {dateFmt.format(d.updatedAt)}
                    </p>
                  </div>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${d.name}`} />}
                    >
                      <MoreHorizontal />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-44">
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
              const trimmed = name.trim().slice(0, 80) || summarizeContent(renaming.contentType, renaming.content);
              try {
                upsertDesign({ ...renaming, name: trimmed, updatedAt: Date.now() });
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Couldn't save.");
              }
              setRenaming(null);
            }}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>Rename design</DialogTitle>
            </DialogHeader>
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus aria-label="Design name" />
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
            <DialogTitle>Delete “<bdi translate="no">{deleting?.name}</bdi>”?</DialogTitle>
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
                if (deleting) deleteDesign(deleting.id);
                toast.success("Design deleted");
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
  return (
    s
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "qrcode"
  );
}
