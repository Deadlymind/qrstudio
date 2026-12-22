import { follow, type Outline } from "./outline";
import { gradientLine, type Scene } from "./scene";
import type { Fill } from "./design";

const short = (value: number) => String(Math.round(value * 1000) / 1000).replace(/^(-?)0\./, "$1.");

/** An outline as the `d` of an SVG path, written with relative commands to keep it small. */
export function pathData(outline: Outline): string {
  let out = "";
  let atX = 0;
  let atY = 0;
  let startX = 0;
  let startY = 0;
  const pair = (x: number, y: number) => {
    const second = short(y);
    return `${short(x)}${second.startsWith("-") ? "" : " "}${second}`;
  };
  follow(outline, {
    move: (x, y) => {
      out += `M${pair(x, y)}`;
      startX = atX = x;
      startY = atY = y;
    },
    line: (x, y) => {
      if (Math.abs(y - atY) < 1e-9) out += `h${short(x - atX)}`;
      else if (Math.abs(x - atX) < 1e-9) out += `v${short(y - atY)}`;
      else out += `l${pair(x - atX, y - atY)}`;
      atX = x;
      atY = y;
    },
    round: (cx, cy, x, y, fromX, fromY) => {
      const r = Math.max(Math.abs(x - fromX), Math.abs(y - fromY));
      const clockwise = (cx - fromX) * (y - cy) - (cy - fromY) * (x - cx) > 0 ? 1 : 0;
      out += `a${short(r)} ${short(r)} 0 0 ${clockwise} ${pair(x - atX, y - atY)}`;
      atX = x;
      atY = y;
    },
    close: () => {
      out += "z";
      atX = startX;
      atY = startY;
    },
  });
  return out;
}

const escape = (text: string) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** The gradient a fill needs, or nothing for a plain colour. */
function gradientMarkup(fill: Fill, size: number, id: string): string {
  if (fill.mode === "solid") return "";
  const stops = `<stop stop-color="${fill.color}"/><stop offset="1" stop-color="${fill.color2}"/>`;
  const units = `id="${id}" gradientUnits="userSpaceOnUse"`;
  if (fill.mode === "radial") return `<radialGradient ${units} cx="${size / 2}" cy="${size / 2}" r="${size / 2}">${stops}</radialGradient>`;
  const { x1, y1, x2, y2 } = gradientLine(fill.rotation, size);
  return `<linearGradient ${units} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops}</linearGradient>`;
}

/** What goes inside an svg element of `scene.size` units: used for files and for print pieces. */
export function sceneMarkup(scene: Scene, id = "q"): string {
  const { size } = scene;
  let defs = "";
  const known = new Map<string, string>();
  const paint = (fill: Fill) => {
    if (fill.mode === "solid") return fill.color;
    const key = JSON.stringify(fill);
    let name = known.get(key);
    if (!name) {
      name = `${id}${known.size + 1}`;
      known.set(key, name);
      defs += gradientMarkup(fill, size, name);
    }
    return `url(#${name})`;
  };
  let body = "";
  if (scene.ground) body += `<path fill="${paint(scene.ground)}" d="M0 0h${size}v${size}h-${size}z"/>`;
  // Layers of one colour become one path.
  let at = 0;
  while (at < scene.layers.length) {
    const fill = paint(scene.layers[at].fill);
    let d = "";
    while (at < scene.layers.length && paint(scene.layers[at].fill) === fill) {
      d += pathData(scene.layers[at].outline);
      at += 1;
    }
    if (d) body += `<path fill="${fill}" d="${d}"/>`;
  }
  if (scene.logo) {
    const { x, y, width, height, src } = scene.logo;
    body += `<image x="${short(x)}" y="${short(y)}" width="${short(width)}" height="${short(height)}" preserveAspectRatio="none" xlink:href="${escape(src)}"/>`;
  }
  return `${defs ? `<defs>${defs}</defs>` : ""}${body}`;
}

/** What stands at the root of a file. A plain `href` is not enough for Illustrator and older versions of Inkscape: they leave the logo out. */
export const svgNames = `xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"`;

/** A complete SVG file. `width` is written as it stands, for example "1024" or "120mm". */
export function sceneToSvg(scene: Scene, width: string, title = ""): string {
  const name = title ? `<title>${escape(title)}</title>` : "";
  return `<svg ${svgNames} viewBox="0 0 ${scene.size} ${scene.size}" width="${width}" height="${width}">${name}${sceneMarkup(scene)}</svg>\n`;
}
