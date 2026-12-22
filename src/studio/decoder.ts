"use client";
import { useEffect, useState } from "react";
import { logoPicture } from "@/draw/canvas";
import type { QRDesign } from "@/qr/design";
import { ask } from "@/work/decoder";
import type { Work } from "@/work/jobs";

/** How fine a code is and how little of it a phone needs to see. `pixels` is null when it does not read at all. */
export type Reach = { pixels: number | null; modules: number };

const logos = new Map<string, number>();
const logoNumber = (logo: string | null) => {
  if (!logo) return 0;
  let known = logos.get(logo);
  if (!known) {
    known = logos.size + 1;
    logos.set(logo, known);
  }
  return known;
};
/** Two designs with the same key give the same picture; the export size does not matter to a camera. */
export const keyOf = (content: string, design: QRDesign): string => JSON.stringify([content, { ...design, logo: logoNumber(design.logo), size: 0 }]);

/** Makes a design ready to travel: the logo goes along as a few pixels, not as a file. */
export async function pack(content: string, design: QRDesign): Promise<Work> {
  if (!design.logo) return { content, design, logo: null };
  const logo = await logoPicture(design.logo).catch(() => null);
  return { content, design: { ...design, logo: logo ? "logo" : null }, logo };
}

const known = new Map<string, Reach>();

/**
 * Measures the code shortly after it stops changing. Until the new figure is there,
 * the last one stays with `busy` set.
 */
export function useReach(content: string, design: QRDesign, first: { key: string; reach: Reach }): { reach: Reach; busy: boolean } {
  const [last, setLast] = useState(first);
  const key = keyOf(content, design);
  useEffect(() => {
    if (!content || known.has(key) || key === first.key) return;
    let active = true;
    let drop = () => {};
    const timer = setTimeout(() => {
      void pack(content, design).then((work) => {
        if (!active) return;
        drop = ask("measure", { kind: "measure", ...work }, (news) => {
          if (news.kind !== "measured") return;
          const reach = { pixels: news.pixels, modules: news.modules };
          known.set(key, reach);
          if (known.size > 200) known.delete(known.keys().next().value as string);
          setLast({ key, reach });
        });
      });
    }, 140);
    return () => {
      active = false;
      clearTimeout(timer);
      drop();
    };
  }, [content, design, key, first.key]);
  const reach = key === first.key ? first.reach : (known.get(key) ?? (last.key === key ? last.reach : null));
  return { reach: reach ?? last.reach, busy: !reach };
}
