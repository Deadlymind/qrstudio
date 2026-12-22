import { parseHex } from "@/qr/colour";
import type { Fill } from "@/qr/design";
import { follow, type Outline } from "@/qr/outline";
import type { Picture } from "@/qr/raster";
import { gradientLine, type Scene } from "@/qr/scene";
import type { Page } from "@/print/page";

/**
 * A small PDF writer: outlines, plain and gradient fills, dashed lines and one
 * picture for the logo. A code that repeats on a sheet is stored once.
 */
const point = 72 / 25.4;
const number = (value: number) => String(Math.round(value * 1e4) / 1e4);
const latin = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0) & 255);

const rgb = (hex: string) => parseHex(hex).map((part) => number(part / 255)).join(" ");

/** Path commands. A quarter circle is one Bézier curve, off by less than a thousandth of its radius. */
function pathOf(outline: Outline): string {
  const out: string[] = [];
  const bend = 0.5522847498;
  follow(outline, {
    move: (x, y) => out.push(`${number(x)} ${number(y)} m`),
    line: (x, y) => out.push(`${number(x)} ${number(y)} l`),
    round: (cx, cy, x, y, fromX, fromY) =>
      out.push(
        `${number(fromX + (cx - fromX) * bend)} ${number(fromY + (cy - fromY) * bend)} ${number(x + (cx - x) * bend)} ${number(y + (cy - y) * bend)} ${number(x)} ${number(y)} c`,
      ),
    close: () => out.push("h"),
  });
  return out.join("\n");
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer> | null> {
  if (typeof CompressionStream === "undefined") return null;
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

class Writer {
  private chunks: Uint8Array<ArrayBuffer>[] = [latin("%PDF-1.7\n%\u00e2\u00e3\u00cf\u00d3\n")];
  private size = this.chunks[0].length;
  private places: number[] = [];
  private put(bytes: Uint8Array<ArrayBuffer>) {
    this.chunks.push(bytes);
    this.size += bytes.length;
  }
  reserve(): number {
    this.places.push(0);
    return this.places.length;
  }
  write(id: number, body: string): number {
    this.places[id - 1] = this.size;
    this.put(latin(`${id} 0 obj\n${body}\nendobj\n`));
    return id;
  }
  add(body: string): number {
    return this.write(this.reserve(), body);
  }
  async stream(entries: string, bytes: Uint8Array<ArrayBuffer>): Promise<number> {
    const packed = await deflate(bytes);
    const data = packed ?? bytes;
    const id = this.reserve();
    this.places[id - 1] = this.size;
    this.put(latin(`${id} 0 obj\n<< ${entries}${packed ? " /Filter /FlateDecode" : ""} /Length ${data.length} >>\nstream\n`));
    this.put(data);
    this.put(latin("\nendstream\nendobj\n"));
    return id;
  }
  end(root: number, info: number): Blob {
    const start = this.size;
    const rows = this.places.map((place) => `${String(place).padStart(10, "0")} 00000 n \n`).join("");
    const count = this.places.length + 1;
    this.put(latin(`xref\n0 ${count}\n0000000000 65535 f \n${rows}trailer\n<< /Size ${count} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${start}\n%%EOF\n`));
    return new Blob(this.chunks, { type: "application/pdf" });
  }
}

/** Text of a PDF entry in UTF-16, so that titles work in every script. */
const textEntry = (text: string) =>
  `<FEFF${Array.from({ length: text.length }, (_, at) => text.charCodeAt(at).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

const box = (size: number) => `0 0 ${number(size)} ${number(size)}`;

function shading(fill: Fill, size: number): string {
  const blend = `<< /FunctionType 2 /Domain [0 1] /C0 [${rgb(fill.color)}] /C1 [${rgb(fill.color2)}] /N 1 >>`;
  const tail = `/ColorSpace /DeviceRGB /Function ${blend} /Extend [true true]`;
  if (fill.mode === "radial") return `<< /ShadingType 3 /Coords [${number(size / 2)} ${number(size / 2)} 0 ${number(size / 2)} ${number(size / 2)} ${number(size / 2)}] ${tail} >>`;
  const { x1, y1, x2, y2 } = gradientLine(fill.rotation, size);
  return `<< /ShadingType 2 /Coords [${[x1, y1, x2, y2].map(number).join(" ")}] ${tail} >>`;
}

/** Puts a code into the file once; its own units are modules, with y running downwards. */
async function writeScene(pdf: Writer, scene: Scene, logo: Picture | null): Promise<number> {
  const { size } = scene;
  const shadings: string[] = [];
  const body: string[] = [];
  const paint = (fill: Fill, path: string) => {
    if (fill.mode === "solid") body.push(`${rgb(fill.color)} rg`, path, "f");
    else {
      shadings.push(`/S${shadings.length} ${shading(fill, size)}`);
      body.push("q", path, "W n", `/S${shadings.length - 1} sh`, "Q");
    }
  };
  if (scene.ground) paint(scene.ground, `${box(size)} re`);
  for (const layer of scene.layers) if (layer.outline.length) paint(layer.fill, pathOf(layer.outline));
  let images = "";
  if (scene.logo && logo) {
    const pixels = logo.width * logo.height;
    const colour = new Uint8Array(pixels * 3);
    const alpha = new Uint8Array(pixels);
    for (let at = 0; at < pixels; at += 1) {
      colour.set(logo.data.subarray(at * 4, at * 4 + 3), at * 3);
      alpha[at] = logo.data[at * 4 + 3];
    }
    const entries = `/Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /BitsPerComponent 8`;
    const mask = alpha.some((value) => value < 255) ? await pdf.stream(`${entries} /ColorSpace /DeviceGray`, alpha) : 0;
    const image = await pdf.stream(`${entries} /ColorSpace /DeviceRGB${mask ? ` /SMask ${mask} 0 R` : ""}`, colour);
    const { x, y, width, height } = scene.logo;
    // Pictures stand on their feet in a PDF, and everything here is upside down.
    body.push("q", `${number(width)} 0 0 ${number(-height)} ${number(x)} ${number(y + height)} cm`, "/L Do", "Q");
    images = ` /XObject << /L ${image} 0 R >>`;
  }
  const resources = `<< ${shadings.length ? `/Shading << ${shadings.join(" ")} >>` : ""}${images} >>`;
  return pdf.stream(`/Type /XObject /Subtype /Form /BBox [${box(size)}] /Resources ${resources}`, latin(body.join("\n")));
}

export async function pagesToPdf(pages: readonly Page[], title: string, logo: Picture | null = null, when = new Date()): Promise<Blob> {
  const pdf = new Writer();
  const catalog = pdf.reserve();
  const tree = pdf.reserve();
  const known = new Map<Scene, { id: number; name: string }>();
  const ids: number[] = [];
  for (const page of pages) {
    const used = new Set<string>();
    // Millimetres from the top left corner, like everywhere else in the app.
    const body = [`${number(point)} 0 0 ${number(-point)} 0 ${number(page.height * point)} cm`];
    for (const item of page.items) {
      if (item.kind === "shape") body.push(`${rgb(item.colour)} rg`, pathOf(item.outline), "f");
      else if (item.kind === "line") {
        body.push("q", `${rgb(item.colour)} RG`, `${number(item.width)} w`, item.dash ? `[${item.dash.map(number).join(" ")}] 0 d` : "[] 0 d");
        body.push(`${number(item.x1)} ${number(item.y1)} m ${number(item.x2)} ${number(item.y2)} l S`, "Q");
      } else if (item.kind === "outline") {
        body.push("q", `${rgb(item.colour)} RG`, `${number(item.width)} w`, item.dash ? `[${item.dash.map(number).join(" ")}] 0 d` : "[] 0 d", pathOf(item.outline), "S", "Q");
      } else {
        let form = known.get(item.scene);
        if (!form) {
          form = { id: await writeScene(pdf, item.scene, logo), name: `C${known.size}` };
          known.set(item.scene, form);
        }
        used.add(`/${form.name} ${form.id} 0 R`);
        const scale = item.size / item.scene.size;
        const [a, x, y] = item.turned ? [-scale, item.x + item.size, item.y + item.size] : [scale, item.x, item.y];
        body.push("q", `${number(a)} 0 0 ${number(a)} ${number(x)} ${number(y)} cm`, `/${form.name} Do`, "Q");
      }
    }
    const content = await pdf.stream("", latin(body.join("\n")));
    ids.push(
      pdf.add(
        `<< /Type /Page /Parent ${tree} 0 R /MediaBox [0 0 ${number(page.width * point)} ${number(page.height * point)}] /Contents ${content} 0 R /Resources << /XObject << ${[...used].join(" ")} >> >> >>`,
      ),
    );
  }
  pdf.write(tree, `<< /Type /Pages /Count ${ids.length} /Kids [${ids.map((id) => `${id} 0 R`).join(" ")}] >>`);
  pdf.write(catalog, `<< /Type /Catalog /Pages ${tree} 0 R /ViewerPreferences << /PrintScaling /None /DisplayDocTitle true >> >>`);
  const stamp = when.toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const info = pdf.add(`<< /Title ${textEntry(title)} /Producer (QRStudio) /CreationDate (D:${stamp}Z) >>`);
  return pdf.end(catalog, info);
}
