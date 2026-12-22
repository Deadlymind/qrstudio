"use client";
import { useEffect, useState } from "react";
import { plural, t } from "@/i18n";
import { readKey, removeKey, toast, writeKey } from "@/kit";
import { asideOf } from "@/kit/keep";
import { dropAllDesigns, keepDesign, useSavedDesigns } from "@/studio/saved";
import { useLocale } from "@/use-locale";

/** What the app was closed with. Open in two tabs, it also keeps the version of the other one. */
const places = ["studio", "table"].flatMap((name) => [name, asideOf(name)]);
type Drafts = Readonly<Record<string, unknown>>;

/** Shows what this browser has kept, and throws it away. */
export function ClearSavedWork() {
  useLocale();
  const designs = useSavedDesigns();
  const [drafts, setDrafts] = useState<Drafts | null>(null);
  useEffect(() => {
    let active = true;
    Promise.all(places.map((place) => readKey(place)))
      .catch(() => [])
      .then((found) => {
        if (active) setDrafts(Object.fromEntries(places.flatMap((place, at) => (found[at] ? [[place, found[at]]] : []))));
      });
    return () => {
      active = false;
    };
  }, []);
  const has = (name: string) => !!drafts && (name in drafts || asideOf(name) in drafts);
  const nothing = !has("studio") && !has("table") && !designs.length;
  const clear = async () => {
    await Promise.all(places.map((place) => removeKey(place))).catch(() => undefined);
    dropAllDesigns();
    setDrafts({});
    toast.success(t("Cleared your saved work"), {
      id: "cleared",
      action: {
        label: t("Undo"),
        onClick: () => {
          for (const design of designs) keepDesign(design);
          void Promise.all(Object.entries(drafts ?? {}).map(([place, draft]) => writeKey(place, draft))).then(() => setDrafts(drafts));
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
          {has("studio") ? <li>{t("The code you are working on")}</li> : null}
          {has("table") ? <li>{t("Your table under Many")}</li> : null}
          {designs.length ? <li>{plural(designs.length, "{count} saved design", "{count} saved designs")}</li> : null}
        </ul>
      ) : null}
      <button type="button" className="btn" disabled={nothing} onClick={() => void clear()}>
        Clear saved work
      </button>
    </>
  );
}
