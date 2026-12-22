"use client";
import { useEffect, useState } from "react";
import { plural, t } from "@/i18n";
import { readKey, removeKey, toast, writeKey } from "@/kit";
import { dropAllDesigns, keepDesign, useSavedDesigns } from "@/studio/saved";
import { useLocale } from "@/use-locale";

type Drafts = { studio?: unknown; table?: unknown };

/** Shows what this browser has kept, and throws it away. */
export function ClearSavedWork() {
  useLocale();
  const designs = useSavedDesigns();
  const [drafts, setDrafts] = useState<Drafts | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all([readKey("studio"), readKey("table")])
      .catch(() => [])
      .then(([studio, table]) => {
        if (active) setDrafts({ studio, table });
      });
    return () => {
      active = false;
    };
  }, []);
  const { studio, table } = drafts ?? {};
  const nothing = !studio && !table && !designs.length;
  const clear = async () => {
    await Promise.all([removeKey("studio"), removeKey("table")]).catch(() => undefined);
    dropAllDesigns();
    setDrafts({});
    toast.success(t("Cleared your saved work"), {
      id: "cleared",
      action: {
        label: t("Undo"),
        onClick: () => {
          for (const design of designs) keepDesign(design);
          void Promise.all([studio && writeKey("studio", studio), table && writeKey("table", table)]).then(() => setDrafts({ studio, table }));
        },
      },
    });
  };
  return (
    <>
      <p role="status" data-user-content="">
        {!drafts ? t("Looking at what this browser has kept…") : nothing ? t("Right now this browser keeps nothing of yours.") : t("Right now this browser keeps:")}
      </p>
      {drafts && !nothing ? (
        <ul data-user-content="">
          {studio ? <li>{t("The code you are working on")}</li> : null}
          {table ? <li>{t("Your table under Many")}</li> : null}
          {designs.length ? <li>{plural(designs.length, "{count} saved design", "{count} saved designs")}</li> : null}
        </ul>
      ) : null}
      <button type="button" className="btn" disabled={nothing} onClick={() => void clear()}>
        Clear saved work
      </button>
    </>
  );
}
