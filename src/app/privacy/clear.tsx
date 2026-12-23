"use client";
import { useEffect, useState } from "react";
import { plural, t } from "@/i18n";
import { asideOf, earlyOf, readKey, removeKeys, toast, writeKeys } from "@/kit";
import { clearShelves, countOn, readShelves, setShelves, type Shelves } from "@/studio/saved";
import { useLocale } from "@/use-locale";

const copies = [asideOf, earlyOf];
/** What the app was closed with. Beside it may lie the version of another tab, and what was typed before the page had woken up. */
const places = ["studio", "table"].flatMap((name) => [name, ...copies.map((copy) => copy(name))]);
type Kept = { drafts: Readonly<Record<string, unknown>>; designs: Shelves };
const look = async (): Promise<Kept> => {
  const [found, designs] = await Promise.all([Promise.all(places.map((place) => readKey(place))).catch(() => []), readShelves()]);
  return { drafts: Object.fromEntries(places.flatMap((place, at) => (found[at] ? [[place, found[at]]] : []))), designs };
};

/** Shows what this browser has kept, and throws it away. */
export function ClearSavedWork() {
  useLocale();
  const [kept, setKept] = useState<Kept | null>(null);
  useEffect(() => {
    let active = true;
    void look().then((found) => {
      if (active) setKept(found);
    });
    return () => {
      active = false;
    };
  }, []);
  const has = (name: string) => !!kept && [name, ...copies.map((copy) => copy(name))].some((place) => place in kept.drafts);
  const designs = kept ? countOn(kept.designs) : 0;
  const nothing = !has("studio") && !has("table") && !designs;
  const clear = async () => {
    // Another tab may have saved something since this page was opened.
    const before = await look();
    await Promise.allSettled([removeKeys(places), clearShelves()]);
    setKept({ drafts: {}, designs: { own: undefined, classic: null } });
    toast.success(t("Cleared your saved work"), {
      id: "cleared",
      action: {
        label: t("Undo"),
        onClick: () => {
          void Promise.all([writeKeys(Object.entries(before.drafts)), setShelves(before.designs)]).then(
            () => setKept(before),
            () => undefined,
          );
        },
      },
    });
  };
  return (
    <>
      <p role="status" data-user-content="">
        {!kept ? t("Looking at what this browser has kept…") : nothing ? t("Right now this browser keeps nothing of yours.") : t("Right now this browser keeps:")}
      </p>
      {kept && !nothing ? (
        <ul data-user-content="">
          {has("studio") ? <li>{t("The code you are working on")}</li> : null}
          {has("table") ? <li>{t("Your table under Many")}</li> : null}
          {designs ? <li>{plural(designs, "{count} saved design", "{count} saved designs")}</li> : null}
        </ul>
      ) : null}
      <button type="button" className="btn" disabled={nothing} onClick={() => void clear()}>
        Clear saved work
      </button>
    </>
  );
}
