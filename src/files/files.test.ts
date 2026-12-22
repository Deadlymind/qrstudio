import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { applyTemplate, DEFAULT_DESIGN, TEMPLATES } from "@/qr/design";
import { encode } from "@/qr/encode";
import { box } from "@/qr/outline";
import { buildScene } from "@/qr/scene";
import { letterOf, parseTable, readTable, separatorOf, textOf } from "./csv";
import { pagesToPdf } from "./pdf";
import { crc32, namer, zip } from "./zip";

describe("tables", () => {
  it("read what spreadsheets write", () => {
    expect(parseTable('\uFEFFName,Link\r\n"Oak, old","say ""hi"""\r\n\r\nBeech,"two\nlines"\r\n')).toEqual([
      ["Name", "Link"],
      ["Oak, old", 'say "hi"'],
      ["Beech", "two\nlines"],
    ]);
  });
  it("come in whatever way a spreadsheet writes letters", () => {
    const file = (...bytes: number[]) => new Uint8Array(bytes).buffer;
    expect(textOf(new Uint8Array(new TextEncoder().encode("Café;木")).buffer)).toBe("Café;木");
    expect(textOf(file(0x43, 0x61, 0x66, 0xe9))).toBe("Café");
    expect(textOf(file(0xff, 0xfe, 0x28, 0x67))).toBe("木");
    expect(textOf(file(0xfe, 0xff, 0x67, 0x28))).toBe("木");
  });
  it("find out what stands between the columns", () => {
    expect([separatorOf("a;b;c\n1,5;2;3\n"), separatorOf("a\tb\n1\t2"), separatorOf("one\ntwo"), separatorOf('"a;b",c\n"d;e",f')]).toEqual([";", "\t", ",", ","]);
  });
  it("tell headings from data", () => {
    expect(readTable("Name,Link\nOak,https://example.com")).toEqual({ head: ["Name", "Link"], rows: [["Oak", "https://example.com"]] });
    expect(readTable("example.com/a\nexample.com/b")).toEqual({ head: ["A"], rows: [["example.com/a"], ["example.com/b"]] });
    expect(readTable("Name,,Link\nOak,x")).toEqual({ head: ["Name", "B", "Link"], rows: [["Oak", "x", ""]] });
    expect(readTable("  \n ")).toEqual({ head: [], rows: [] });
  });
  it("name columns like a spreadsheet", () => {
    expect([0, 25, 26, 701, 702].map(letterOf)).toEqual(["A", "Z", "AA", "ZZ", "AAA"]);
  });
});

describe("zip files", () => {
  const bytes = (text: string) => new TextEncoder().encode(text);
  it("know the usual checksum", () => {
    expect(crc32(bytes("123456789"))).toBe(0xcbf43926);
  });
  it("can be opened again", async () => {
    const files = [
      { name: "alt/Eiche.png", bytes: bytes("one") },
      { name: "Größe 2 – 木.svg", bytes: bytes("three") },
    ];
    const packed = new Uint8Array(await zip(files, new Date(2027, 4, 16, 9, 30, 10)).arrayBuffer());
    const view = new DataView(packed.buffer);
    const end = packed.length - 22;
    expect(view.getUint32(end, true)).toBe(0x06054b50);
    expect(view.getUint16(end + 10, true)).toBe(2);
    let at = view.getUint32(end + 16, true);
    for (const { name, bytes: content } of files) {
      expect(view.getUint32(at, true)).toBe(0x02014b50);
      const long = view.getUint16(at + 28, true);
      expect(new TextDecoder().decode(packed.subarray(at + 46, at + 46 + long))).toBe(name);
      const start = view.getUint32(at + 42, true);
      expect(view.getUint32(start, true)).toBe(0x04034b50);
      expect(view.getUint32(start + 14, true)).toBe(crc32(content));
      const from = start + 30 + view.getUint16(start + 26, true);
      expect([...packed.subarray(from, from + view.getUint32(start + 18, true))]).toEqual([...content]);
      at += 46 + long;
    }
    expect(at).toBe(end);
  });
  it("never hold the same name twice", () => {
    const name = namer();
    expect([name("https://www.example.com/a/", "png", "x"), name("example.com/A", "png", "x"), name("example.com/a", "png", "x"), name(' .."<>', "png", "code"), name("", "png", "code"), name("Wi-Fi: Slow but kind", "png", "x"), name("a".repeat(200), "svg", "x")]).toEqual([
      "example.com-a.png",
      "example.com-A-2.png",
      "example.com-a-3.png",
      "code.png",
      "code-2.png",
      "Wi-Fi Slow but kind.png",
      `${"a".repeat(60)}.svg`,
    ]);
  });
});

describe("pdf files", () => {
  const scene = buildScene(encode("https://example.com/soup", "M") ?? never(), applyTemplate(DEFAULT_DESIGN, TEMPLATES.find(({ id }) => id === "sunset") ?? TEMPLATES[0]));
  function never(): never {
    throw new Error("no code");
  }
  /** The parts of a PDF as text, its packed streams unpacked. */
  const open = async (blob: Blob) => {
    const bytes = Buffer.from(await blob.arrayBuffer());
    const text = bytes.toString("latin1");
    const streams: string[] = [];
    for (let at = text.indexOf("stream\n"); at >= 0; at = text.indexOf("stream\n", text.indexOf("endstream", at) + 9)) {
      const length = Number(/\/Length (\d+) >>\n$/.exec(text.slice(0, at))?.[1]);
      const body = bytes.subarray(at + 7, at + 7 + length);
      streams.push(text.slice(0, at).endsWith(`/Filter /FlateDecode /Length ${length} >>\n`) ? inflateSync(body).toString("latin1") : body.toString("latin1"));
    }
    return { text, streams };
  };

  it("have the size asked for and point at their parts correctly", async () => {
    const code = { kind: "code", scene, x: 45, y: 100, size: 120 } as const;
    const page = { width: 210, height: 297, items: [{ kind: "shape" as const, colour: "#ffd22e", outline: box(0, 0, 210, 297) }, code, { ...code, y: 10, size: 60, turned: true }] };
    const { text, streams } = await open(await pagesToPdf([page, page], "Suppe – スープ", null, new Date(Date.UTC(2027, 4, 16))));
    expect(text.startsWith("%PDF-1.7")).toBe(true);
    expect(text).toContain("/MediaBox [0 0 595.2756 841.8898]");
    expect(text).toContain("/Count 2");
    expect(text).toContain("/PrintScaling /None");
    expect(text).toContain("(D:20270516000000Z)");
    // Every entry of the table leads to the object with that number.
    const start = Number(/startxref\n(\d+)\n%%EOF\n$/.exec(text)?.[1]);
    const rows = text.slice(start).split("\n").slice(3).filter((row) => / 00000 n $/.test(row));
    expect(rows.length).toBeGreaterThan(5);
    rows.forEach((row, at) => expect(text.slice(Number(row.slice(0, 10)), Number(row.slice(0, 10)) + 12)).toMatch(new RegExp(`^${at + 1} 0 obj`)));
    // The same code twice on two sheets is in the file once.
    expect(text.split("/Subtype /Form").length - 1).toBe(1);
    expect(streams.filter((stream) => stream.includes("/C0 Do"))).toHaveLength(2);
    expect(text).toContain("/ShadingType 2");
  });

  it("carry a logo with its see-through parts", async () => {
    const data = new Uint8ClampedArray(2 * 2 * 4).fill(200);
    data[3] = 0;
    const withLogo = { ...scene, logo: { src: "data:image/png;base64,", x: 10, y: 10, width: 4, height: 4 } };
    const { text } = await open(await pagesToPdf([{ width: 50, height: 50, items: [{ kind: "code", scene: withLogo, x: 0, y: 0, size: 50 }] }], "x", { width: 2, height: 2, data }));
    expect(text).toContain("/SMask");
    expect(text).toContain("/ColorSpace /DeviceGray");
  });
});
