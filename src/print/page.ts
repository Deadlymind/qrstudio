import type { Outline } from "@/qr/outline";
import type { Scene } from "@/qr/scene";
import { pathData, sceneMarkup, svgNames } from "@/qr/svg";

/** A sheet of paper in millimetres with things on it, before it becomes an SVG or a PDF. */
export type Item =
  | { kind: "shape"; outline: Outline; colour: string }
  | { kind: "outline"; outline: Outline; colour: string; width: number; dash?: readonly number[] }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; colour: string; width: number; dash?: readonly number[] }
  | { kind: "code"; scene: Scene; x: number; y: number; size: number; /** Upside down, for the back of a table tent. */ turned?: boolean };

export type Page = { width: number; height: number; items: Item[] };

const short = (value: number) => String(Math.round(value * 1000) / 1000);
const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);
const dashes = (dash?: readonly number[]) => (dash ? ` stroke-dasharray="${dash.join(" ")}"` : "");

/** What goes inside an svg element of `width` by `height` units. A code that repeats is written once. */
export function pageMarkup(page: Page, id = "p"): string {
  const scenes = new Map<Scene, string>();
  let defs = "";
  let body = "";
  for (const item of page.items) {
    if (item.kind === "shape") body += `<path fill="${item.colour}" d="${pathData(item.outline)}"/>`;
    else if (item.kind === "outline") body += `<path fill="none" stroke="${item.colour}" stroke-width="${short(item.width)}"${dashes(item.dash)} d="${pathData(item.outline)}"/>`;
    else if (item.kind === "line") body += `<path stroke="${item.colour}" stroke-width="${short(item.width)}"${dashes(item.dash)} d="M${short(item.x1)} ${short(item.y1)}L${short(item.x2)} ${short(item.y2)}"/>`;
    else {
      let name = scenes.get(item.scene);
      if (!name) {
        name = `${id}${scenes.size + 1}`;
        scenes.set(item.scene, name);
        defs += `<g id="${name}">${sceneMarkup(item.scene, `${name}-`)}</g>`;
      }
      const scale = item.size / item.scene.size;
      const place = item.turned ? `translate(${short(item.x + item.size)} ${short(item.y + item.size)}) scale(${-scale})` : `translate(${short(item.x)} ${short(item.y)}) scale(${scale})`;
      // The old way to write it, which every drawing program knows.
      body += `<use xlink:href="#${name}" transform="${place}"/>`;
    }
  }
  return `${defs ? `<defs>${defs}</defs>` : ""}${body}`;
}

export function pageToSvg(page: Page, title: string): string {
  return `<svg ${svgNames} viewBox="0 0 ${page.width} ${page.height}" width="${page.width}mm" height="${page.height}mm"><title>${escape(title)}</title>${pageMarkup(page)}</svg>\n`;
}
