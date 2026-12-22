"use client";
import { useEffect, useState } from "react";
import { plural, t } from "@/i18n";
import { readKey, removeKey, toast, writeKey } from "@/kit";
import { dropAllDesigns, keepDesign, useSavedDesigns } from "@/studio/saved";
import { useLocale } from "@/use-locale";

/** Shows what this browser has kept, and throws it away. */
export function ClearSavedWork() {
  useLocale();
  const designs = useSavedDesigns();
  const [draft, setDraft] = useState<unknown>(undefined);
  useEffect(() => {
    let active = true;
    readKey("studio")
      .then((found) => {
        if (active) setDraft(found ?? null);
      })
      .catch(() => {
        if (active) setDraft(null);
      });
    return () => {
      active = false;
    };
  }, []);
  const nothing = !draft && !designs.length;
  const clear = async () => {
    const before = { draft, designs };
    await removeKey("studio").catch(() => undefined);
    dropAllDesigns();
    setDraft(null);
    toast.success(t("Cleared your saved work"), {
      id: "cleared",
      action: {
        label: t("Undo"),
        onClick: () => {
          for (const design of [...before.designs].reverse()) keepDesign(design);
          if (before.draft) void writeKey("studio", before.draft).then(() => setDraft(before.draft));
        },
      },
    });
  };
  return (
    <>
      <p role="status" data-user-content="">
        {draft === undefined
          ? t("Looking at what this browser has kept…")
          : nothing
            ? t("Right now this browser keeps nothing of yours.")
            : [draft ? t("Right now this browser keeps the code you are working on.") : "", designs.length ? plural(designs.length, "It also keeps {count} saved design.", "It also keeps {count} saved designs.") : ""].filter(Boolean).join(" ")}
      </p>
      <button type="button" className="btn" disabled={nothing} onClick={() => void clear()}>
        Clear saved work
      </button>
    </>
  );
}
