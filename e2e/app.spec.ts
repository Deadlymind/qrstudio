// What people do with this app, from the first link to the printed sheet.
import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import jsQR from "jsqr";
import { samples as posters } from "../src/qr/samples";
import { png, samples, type Sample } from "./samples";
import { overflow, settle, shoot, sizes, watch } from "./site";

type Saved = { name: string; bytes: Buffer };

/** What a decoder reads in a picture; the browser only turns the file into pixels. */
async function read(page: Page, bytes: Buffer, type = "image/png"): Promise<string | null> {
  const { width, height, data } = await page.evaluate(
    async ({ source, type }) => {
      const image = new Image();
      image.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(source), (letter) => letter.charCodeAt(0))], { type }));
      await image.decode();
      const scale = Math.min(1, 1100 / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
      const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
      pen.fillStyle = "#ffffff";
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = pen.getImageData(0, 0, canvas.width, canvas.height).data;
      let text = "";
      for (let at = 0; at < pixels.length; at += 8192) text += String.fromCharCode(...pixels.subarray(at, at + 8192));
      return { width: canvas.width, height: canvas.height, data: btoa(text) };
    },
    { source: bytes.toString("base64"), type },
  );
  return jsQR(new Uint8ClampedArray(Buffer.from(data, "base64")), width, height)?.data ?? null;
}

/** The code as it stands on the screen, once its squares have stopped turning. */
async function readScreen(page: Page, picture: Locator = page.locator(".sheet .picture")): Promise<string | null> {
  await page.waitForTimeout(350);
  return read(page, await picture.screenshot());
}

async function saved(page: Page, action: () => Promise<unknown>, timeout = 30_000): Promise<Saved> {
  const [file] = await Promise.all([page.waitForEvent("download", { timeout }), action()]);
  return { name: file.suggestedFilename(), bytes: readFileSync(await file.path()) };
}

/** Names and contents of a ZIP file that stores its files as they are. */
function unzip(bytes: Buffer): Saved[] {
  const out: Saved[] = [];
  let at = bytes.readUInt32LE(bytes.length - 6);
  while (bytes.readUInt32LE(at) === 0x02014b50) {
    const [size, long, start] = [bytes.readUInt32LE(at + 24), bytes.readUInt16LE(at + 28), bytes.readUInt32LE(at + 42)];
    const from = start + 30 + bytes.readUInt16LE(start + 26);
    out.push({ name: bytes.toString("utf8", at + 46, at + 46 + long), bytes: bytes.subarray(from, from + size) });
    at += 46 + long;
  }
  return out;
}

const open = async (page: Page, size: keyof typeof sizes = "desktop", address = "/") => {
  await page.setViewportSize(sizes[size]);
  await page.goto(address);
  await settle(page);
};
/** Waits until the page has stopped scrolling, which it does smoothly. */
const still = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) => {
        let [last, calm] = [-1, 0];
        const look = () => {
          calm = scrollY === last ? calm + 1 : 0;
          last = scrollY;
          if (calm > 8) done();
          else requestAnimationFrame(look);
        };
        look();
      }),
  );
/** Puts something at the top of the window, as a visitor's scrolling would. */
const bring = async (page: Page, what: Locator) => {
  await what.evaluate((element) => element.scrollIntoView({ block: "start", behavior: "instant" }));
  await still(page);
};
/** Lets a file fall onto the page, as from a folder. */
const drop = async (page: Page, { name, mimeType, buffer }: Sample) => {
  const dataTransfer = await page.evaluateHandle(
    ({ name, type, source }) => {
      const transfer = new DataTransfer();
      transfer.items.add(new File([Uint8Array.from(atob(source), (letter) => letter.charCodeAt(0))], name, { type }));
      return transfer;
    },
    { name, type: mimeType, source: buffer.toString("base64") },
  );
  await page.dispatchEvent("body", "drop", { dataTransfer });
};
/** How much of the width of a picture its squares take up. */
const share = (page: Page, bytes: Buffer) =>
  page.evaluate(async (source) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: image.naturalWidth, height: image.naturalHeight });
    const pen = canvas.getContext("2d") as CanvasRenderingContext2D;
    pen.drawImage(image, 0, 0);
    const { data } = pen.getImageData(0, 0, canvas.width, canvas.height);
    let [first, last] = [canvas.width, -1];
    for (let at = 0; at < data.length; at += 4) {
      if (data[at] > 127) continue;
      first = Math.min(first, (at / 4) % canvas.width);
      last = Math.max(last, (at / 4) % canvas.width);
    }
    return (last - first + 1) / canvas.width;
  }, bytes.toString("base64"));
/** Whether one thing on the screen lies on another. */
const onTop = async (one: Locator, other: Locator) => {
  const [a, b] = [await one.boundingBox(), await other.boundingBox()];
  return !!a && !!b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
};
/** What the first code on the page holds: this page, in this design. */
const home = "https://qrstudio.deadlymind.com?look=new";
const field = (page: Page) => page.getByRole("textbox", { name: "Type a link" });
/** One of several, by its name. The choice itself is an invisible field over its picture. */
const choose = (page: Page | Locator, name: string) => page.getByRole("radio", { name, exact: true }).check();
const tab = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });
/** The code beside the tool, with the way out below it. */
const stage = (page: Page) => page.getByRole("complementary", { name: "Your code" });

test.describe("before any script has run", () => {
  test.use({ javaScriptEnabled: false });
  test("the first code is there and can be scanned", async ({ page, browser }) => {
    await page.setViewportSize(sizes.desktop);
    await page.goto("/");
    await shoot(page, "no-script.desktop");
    const picture = await page.locator(".sheet .picture").screenshot();
    const other = await browser.newPage();
    expect(await read(other, picture)).toBe(home);
    await other.close();
    await expect(page.locator(".hero .reach")).toContainText("Reads from about");
  });
});

test.describe("without a connection", () => {
  test.use({ serviceWorkers: "allow" });
  test("the decoder still looks at the code, and files are still made", async ({ page, context }) => {
    test.setTimeout(120_000);
    await open(page);
    await page.waitForFunction(() => document.documentElement.dataset.offline === "ready", undefined, { timeout: 50_000 });
    await context.setOffline(true);
    await page.reload();
    await settle(page);
    await field(page).fill("example.com/soup");
    await tab(page, "Test").click();
    await expect(page.getByRole("heading", { name: "All 6 photographs read" })).toBeVisible({ timeout: 40_000 });
    // What writes PDF is only loaded when somebody asks for one.
    await choose(stage(page), "PDF");
    const file = await saved(page, () => stage(page).getByRole("button", { name: "Download PDF" }).click());
    expect(file.bytes.subarray(0, 5).toString()).toBe("%PDF-");
  });
});

test("a link becomes a code with every key, undo takes it back, a reload keeps it", async ({ page }) => {
  const problems = watch(page);
  await open(page);
  expect(await readScreen(page)).toBe(home);
  await expect(page.getByRole("spinbutton", { name: "Distance in metres" }).first()).toHaveValue("3");
  await expect(page.getByRole("spinbutton", { name: "Printed width in centimetres" }).first()).toHaveValue("12");

  await field(page).click();
  await page.keyboard.type("example.com");
  expect(await readScreen(page)).toBe("https://example.com");
  await page.keyboard.type("/soup");
  expect(await readScreen(page)).toBe("https://example.com/soup");
  await shoot(page, "typed.desktop");
  await field(page).fill("The soup is leek again");
  expect(await readScreen(page)).toBe("The soup is leek again");
  await expect(page.getByText("This is no web address, so a phone will show it as text.")).toBeVisible();
  await field(page).fill("example.com/soup");

  // A different step, so that undo has something to take back on its own.
  await choose(page, "Dots");
  await expect(page.getByRole("radio", { name: "Dots", exact: true })).toBeChecked();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Dots", exact: true })).not.toBeChecked();
  await page.getByRole("button", { name: "Redo", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Dots", exact: true })).toBeChecked();
  expect(await readScreen(page)).toBe("https://example.com/soup");

  await page.waitForTimeout(1500);
  await page.reload();
  await settle(page);
  await expect(field(page)).toHaveValue("example.com/soup");
  await expect(page.getByRole("radio", { name: "Dots", exact: true })).toBeChecked();
  expect(await readScreen(page)).toBe("https://example.com/soup");
  expect(problems).toEqual([]);
});

test("starting anew can be taken back, and what was wiped out stays away", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  await choose(page, "Dots");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(field(page)).toHaveValue("");
  await expect(page.getByRole("button", { name: "New", exact: true })).toBeDisabled();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(field(page)).toHaveValue("example.com/soup");
  await expect(page.getByRole("radio", { name: "Dots", exact: true })).toBeChecked();

  // The message offers the same, until something else has changed.
  const offer = page.locator(".k-toasts").getByRole("button", { name: "Undo" });
  await page.getByRole("button", { name: "New", exact: true }).click();
  await offer.click();
  await expect(field(page)).toHaveValue("example.com/soup");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(offer).toBeVisible();
  await field(page).fill("example.com/bread");
  await expect(offer).toHaveCount(0);

  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.waitForTimeout(400);
  await page.reload();
  await settle(page);
  await page.waitForTimeout(400);
  await expect(field(page)).toHaveValue("");
  await expect(page.getByRole("radio", { name: "Dots", exact: true })).not.toBeChecked();
});

test("comes back to the open tab after a reload", async ({ page }) => {
  await open(page, "desktop", "/#test");
  await expect(tab(page, "Test")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "All 6 photographs read" })).toBeVisible({ timeout: 40_000 });
  await tab(page, "Many").click();
  await page.reload();
  await settle(page);
  await expect(tab(page, "Many")).toHaveAttribute("aria-selected", "true");
  await tab(page, "Code").click();
  expect(new URL(page.url()).hash).toBe("");
});

test("the first screen stands still while the page wakes up, and the way out is on it", async ({ page, browser, baseURL }) => {
  const asleep = await browser.newContext({ javaScriptEnabled: false, baseURL });
  const before = await asleep.newPage();
  for (const [width, height] of [[1440, 900], [1366, 650], [1280, 720], [1024, 768], [390, 844], [360, 740]] as const) {
    const look = async (where: Page) => {
      await where.setViewportSize({ width, height });
      await where.goto("/");
      await settle(where);
      return Number.parseFloat(await where.locator("h1 .fitted").evaluate((words) => getComputedStyle(words).fontSize));
    };
    const drawn = await look(before);
    const fitted = await look(page);
    expect(Math.abs(fitted - drawn), `the headline at ${width} by ${height}: ${drawn} px, then ${fitted} px`).toBeLessThan(1.5);
    if (width < 960) continue;
    const button = await page.locator(".hero").getByRole("button", { name: "Download PNG" }).boundingBox();
    expect(button && button.y + button.height, `the button at ${width} by ${height}`).toBeLessThan(height);
  }
  await asleep.close();
});

test("measures in centimetres and metres or in inches and feet", async ({ page }) => {
  await open(page);
  const hero = page.locator(".hero");
  await hero.getByRole("button", { name: "m: Use inches and feet", exact: true }).click();
  await expect(hero.getByRole("spinbutton", { name: "Printed width in inches" })).toHaveValue("4.7");
  const feet = Number(await hero.getByRole("spinbutton", { name: "Distance in feet" }).inputValue());
  expect(feet).toBeGreaterThan(9);
  expect(feet).toBeLessThan(11);
  await page.reload();
  await settle(page);
  await expect(hero.getByRole("spinbutton", { name: "Distance in feet" })).toHaveValue(String(feet));
  await hero.getByRole("button", { name: "in: Use centimetres and metres", exact: true }).click();
  await expect(hero.getByRole("spinbutton", { name: "Distance in metres" })).toHaveValue("3");
});

test("too much content and impossible numbers get an answer, not a broken code", async ({ page }) => {
  const problems = watch(page);
  const text = "Leek soup again. ".repeat(110);
  await open(page);
  await field(page).fill(text);
  await choose(page, "High");
  const out = stage(page);
  await expect(out.getByText("This is more than one QR code can hold. Shorten it, or lower the error correction.")).toBeVisible();
  await bring(page, page.locator("#studio"));
  await expect(out.locator(".export .note")).toHaveText("Too much content for one QR code");
  // Without a code of its own the tool keeps all its choices.
  await expect(page.getByRole("radio", { name: "Sunset" })).toHaveCount(1);
  await expect(page.getByRole("radio", { name: "Liquid" })).toHaveCount(1);
  // It looks switched off, but whoever presses it all the same is told why.
  await out.getByRole("button", { name: "Download PNG" }).click({ force: true });
  await expect(page.locator(".k-toasts").getByText("Too much content for one QR code")).toBeVisible();
  await shoot(page, "too-long.desktop");
  await out.getByRole("button", { name: "Full screen" }).click({ force: true });
  await choose(page, "Low");
  await expect(out.locator(".export .note")).toHaveCount(0);
  // What could not be shown before does not open by itself now.
  await expect(page.getByRole("dialog", { name: "The code in full screen" })).toBeHidden();
  const file = await saved(page, () => out.getByRole("button", { name: "Download PNG" }).click());
  expect(await read(page, file.bytes)).toBe(text);

  const size = out.getByRole("spinbutton", { name: "Size" });
  await size.fill("99999");
  await size.blur();
  await expect(size).toHaveValue("4096");
  await size.fill("");
  await size.blur();
  await expect(size).toHaveValue("4096");
  const width = out.getByRole("spinbutton", { name: "Printed width in centimetres" });
  await width.fill("0");
  await width.blur();
  await expect(width).toHaveValue("1");
  await field(page).fill("");
  expect(await readScreen(page)).toBe(home);
  expect(problems).toEqual([]);
});

test("downloads what is on the screen in five formats", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  const first = await saved(page, () => page.locator(".hero").getByRole("button", { name: "Download PNG" }).click());
  expect(first.name).toBe("example.com-soup.png");
  expect(first.bytes.readUInt32BE(16)).toBe(1024);
  expect(await read(page, first.bytes)).toBe("https://example.com/soup");

  await bring(page, page.locator("#studio"));
  await shoot(page, "code.desktop");
  const out = stage(page);
  await expect(out.getByRole("button", { name: "Download PNG" })).toBeVisible();
  await out.getByRole("spinbutton", { name: "Size" }).fill("300");
  for (const [format, ending, type] of [["PNG", "png", "image/png"], ["SVG", "svg", "image/svg+xml"], ["JPEG", "jpg", "image/jpeg"], ["WebP", "webp", "image/webp"]]) {
    await choose(out, format);
    const file = await saved(page, () => out.getByRole("button", { name: `Download ${format}` }).click());
    expect(file.name).toBe(`example.com-soup.${ending}`);
    expect(await read(page, file.bytes, type), format).toBe("https://example.com/soup");
    if (format === "PNG") expect(file.bytes.readUInt32BE(16)).toBe(300);
    if (format === "SVG") {
      expect(file.bytes.toString()).toContain('width="300"');
      expect(file.bytes.length).toBeLessThan(6000);
    }
  }
  await choose(out, "PDF");
  await out.getByRole("spinbutton", { name: "Width", exact: true }).fill("10");
  const pdf = await saved(page, () => out.getByRole("button", { name: "Download PDF" }).click());
  expect(pdf.name).toBe("example.com-soup.pdf");
  expect(pdf.bytes.toString("latin1")).toContain("/MediaBox [0 0 283.4646 283.4646]");

  // Whoever clicks twice out of habit gets one file.
  let files = 0;
  page.on("download", () => (files += 1));
  await choose(out, "SVG");
  await out.getByRole("button", { name: "Download SVG" }).dblclick();
  await page.waitForTimeout(1200);
  expect(files).toBe(1);
});

test("a picture holds the code as large as it promises, at every size", async ({ page }) => {
  await open(page);
  // 24 bytes make 25 squares each way, and the empty border adds 8.
  await field(page).fill("example.com/soup");
  await bring(page, page.locator("#studio"));
  const out = stage(page);
  for (const size of [128, 200, 256, 300, 511]) {
    await out.getByRole("spinbutton", { name: "Size" }).fill(String(size));
    const file = await saved(page, () => out.getByRole("button", { name: "Download PNG" }).click());
    expect(file.bytes.readUInt32BE(16)).toBe(size);
    expect(Math.abs((await share(page, file.bytes)) - 25 / 33), `${size} pixels`).toBeLessThan(0.012);
    expect(await read(page, file.bytes), `${size} pixels`).toBe("https://example.com/soup");
  }
});

/** The list of the classic design, which has the same address, and puts it there. */
const classic = (page: Page) => page.evaluate(() => localStorage.getItem("qrstudio:designs:v1"));
const setClassic = (page: Page, list: readonly object[]) => page.evaluate((text) => localStorage.setItem("qrstudio:designs:v1", text), JSON.stringify(list));

test("a design saved by the first version opens as it was, and nothing in the store gets lost", async ({ page }) => {
  // The first version said nothing about the shape of a logo.
  const logo = `data:image/png;base64,${png(512, 160, () => [200, 30, 30, 255]).buffer.toString("base64")}`;
  const old = { id: "old", name: "Kitchen door", createdAt: 1, updatedAt: 1, contentType: "url", content: { url: "example.com/soup" }, design: { errorCorrection: "H", logo, logoSize: 0.3, size: 1024 } };
  const strange = { id: "later", name: "From a later version", contentType: "scent", content: { smell: "leek" } };
  await open(page);
  await setClassic(page, [old, strange]);
  await page.reload();
  await settle(page);
  await field(page).fill("example.com/bread");
  await page.getByRole("button", { name: "Saved designs" }).click();
  const box = page.getByRole("dialog", { name: "Saved designs" });
  await box.getByRole("button", { name: "Open Kitchen door", exact: true }).click();
  await expect(field(page)).toHaveValue("example.com/soup");
  const drawn = page.locator(".sheet .picture image");
  const [width, height] = await Promise.all(["width", "height"].map(async (name) => Number(await drawn.getAttribute(name))));
  expect(width / height).toBeCloseTo(3.2, 2);
  expect(await readScreen(page)).toBe("https://example.com/soup");

  // It took the place of what was there, which can be had back.
  const offer = page.locator(".k-toasts").getByRole("button", { name: "Undo" });
  await expect(page.locator(".k-toasts").getByText("Opened Kitchen door")).toBeVisible();
  await offer.click();
  await expect(field(page)).toHaveValue("example.com/bread");

  // Another design is saved here. The list of the classic design stays as it is, with what this version cannot read.
  const saves = page.getByRole("button", { name: "Saved designs" });
  const names = box.getByRole("listitem").getByRole("heading");
  await saves.click();
  await box.getByRole("textbox", { name: "Name" }).fill("Bread bin");
  await box.getByRole("button", { name: "Save design" }).click();
  await expect(names).toHaveText(["Bread bin", "Kitchen door"]);
  expect(await classic(page)).toBe(JSON.stringify([old, strange]));

  // Later somebody goes on over there: with the design from before, and with a new one. Both arrive, and neither twice.
  const newer = { ...old, updatedAt: 2, content: { url: "example.com/stew" } };
  const another = { ...old, id: "another", name: "Back door", createdAt: 3, updatedAt: 3 };
  await setClassic(page, [another, newer, strange]);
  await page.reload();
  await settle(page);
  await saves.click();
  await expect(names).toHaveText(["Bread bin", "Back door", "Kitchen door"]);
  // What is deleted here does not come back from there.
  await box.getByRole("listitem").filter({ hasText: "Back door" }).getByRole("button", { name: "Delete" }).click();
  await expect(box.getByText("Deleted Back door")).toBeVisible();
  await page.reload();
  await settle(page);
  await saves.click();
  await expect(names).toHaveText(["Bread bin", "Kitchen door"]);
  await box.getByRole("button", { name: "Open Kitchen door", exact: true }).click();
  await expect(field(page)).toHaveValue("example.com/stew");

  // "Clear saved work" means both lists, and so does the way back. Two are here, and two more only over there.
  await page.goto("/privacy/");
  await expect(page.getByText("4 saved designs")).toBeVisible();
  await page.getByRole("button", { name: "Clear saved work" }).click();
  await expect(page.getByText("Right now this browser keeps nothing of yours.")).toBeVisible();
  expect(await classic(page)).toBeNull();
  await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("4 saved designs")).toBeVisible();
  expect(await classic(page)).toBe(JSON.stringify([another, newer, strange]));
  await open(page);
  await saves.click();
  await expect(names).toHaveText(["Bread bin", "Kitchen door"]);
});

test("fills the screen with the code, but never with an example", async ({ page }) => {
  await open(page);
  await choose(page, "Contact");
  await bring(page, page.locator("#studio"));
  const button = stage(page).getByRole("button", { name: "Full screen" });
  const full = page.getByRole("dialog", { name: "The code in full screen" });
  await button.click({ force: true });
  const why = page.locator(".k-toasts").getByText("This is an example. Fill in the fields to make your own.");
  await expect(why).toBeVisible();
  await expect(full).toBeHidden();
  await page.getByRole("textbox", { name: "First name" }).fill("Minna");
  // The reason goes as soon as it is none any more, and what could not be opened before stays closed.
  await expect(why).toHaveCount(0);
  await expect(full).toBeHidden();
  await button.click();
  await expect(full).toBeVisible();
  expect(await readScreen(page, full.locator(".picture"))).toContain("Minna");
  await shoot(page, "full.desktop");
  await page.keyboard.press("Escape");
  await expect(full).toBeHidden();
  await button.click();
  await full.locator("> .btn").click();
  await expect(full).toBeHidden();
});

test("every step can be taken back, down to the first one, and made again", async ({ page }) => {
  await open(page);
  const tools = page.locator(".tools");
  const [undo, redo] = ["Undo", "Redo"].map((name) => tools.getByRole("button", { name }));
  await field(page).fill("example.com/soup");
  for (const name of ["Ocean", "Liquid", "High"]) await choose(page, name);
  await stage(page).getByRole("spinbutton", { name: "Printed width in centimetres" }).fill("30");
  await drop(page, samples.svg());
  await expect(page.getByText("Logo added", { exact: true })).toBeVisible();
  await choose(page, "Contact");
  await page.getByRole("textbox", { name: "First name" }).fill("Minna");
  await tab(page, "Print").click();
  await page.getByRole("textbox", { name: "Headline" }).fill("Out of tune?");
  for (let step = 0; step < 40 && (await undo.isEnabled()); step += 1) await undo.click();
  await expect(undo).toBeDisabled();
  await expect(tools.getByRole("button", { name: "New" })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "Headline" })).toHaveValue("Scan me");
  await tab(page, "Code").click();
  await expect(field(page)).toHaveValue("");
  expect(await readScreen(page)).toBe(home);
  for (let step = 0; step < 40 && (await redo.isEnabled()); step += 1) await redo.click();
  await expect(redo).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "First name" })).toHaveValue("Minna");
  await expect(page.getByRole("button", { name: "Replace" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Liquid", exact: true })).toBeChecked();
});

test("keeps both versions when two tabs work on different codes", async ({ page, context }) => {
  await open(page);
  const other = await context.newPage();
  await open(other);
  // What changes in the first second after opening counts as the app's own doing.
  await other.waitForTimeout(1200);
  await field(page).fill("example.com/soup");
  await page.waitForTimeout(1200);
  await field(other).fill("example.com/bread");
  await other.waitForTimeout(1200);
  await other.reload();
  await settle(other);
  await expect(field(other)).toHaveValue("example.com/bread");
  await other.getByRole("button", { name: "Show the other one" }).click();
  await expect(field(other)).toHaveValue("example.com/soup");
  await other.getByRole("button", { name: "Switch back" }).click();
  await expect(field(other)).toHaveValue("example.com/bread");
  // And both are gone once somebody has cleared them.
  await other.waitForTimeout(400);
  await other.goto("/privacy/");
  await other.getByRole("button", { name: "Clear saved work" }).click();
  await expect(other.getByText("Right now this browser keeps nothing of yours.")).toBeVisible();
  await open(other);
  await expect(field(other)).toHaveValue("");
});

test("says what is wrong with a file it cannot use", async ({ page }) => {
  const problems = watch(page);
  await open(page);
  const news = page.locator(".k-toasts");
  await drop(page, { name: "holiday.png", mimeType: "image/png", buffer: Buffer.from("This is a letter, not a picture.") });
  await expect(news.getByText("Couldn't read that image.")).toBeVisible();
  await drop(page, samples.pdf());
  await expect(news.getByText(/\.pdf is not a file this app can open/)).toBeVisible();
  // A picture without a code, dropped anywhere, can only be meant as a logo.
  await drop(page, samples.image());
  await expect(news.getByText("Logo added", { exact: true })).toBeVisible({ timeout: 20_000 });
  // The message stands beside the code, which somebody may be scanning, and above the link that is being typed.
  expect(await readScreen(page)).toBe(home);
  for (const other of [field(page), page.locator(".hero").getByRole("button", { name: "Download PNG" })]) expect(await onTop(news.locator(".k-toast").last(), other)).toBe(false);
  await shoot(page, "message.desktop");
  // A table with nothing in it leaves an empty table, not a broken page.
  await drop(page, { name: "empty.csv", mimeType: "text/csv", buffer: Buffer.alloc(0) });
  await expect(tab(page, "Many")).toHaveAttribute("aria-selected", "true");
  await still(page);
  await expect(page.getByRole("textbox", { name: "Your table" })).toBeInViewport();
  await expect(page.getByText("Your codes will show here, one for every row.").first()).toBeVisible();
  // Another program may keep a file to itself.
  await page.evaluate(() => {
    Blob.prototype.arrayBuffer = () => Promise.reject(new DOMException("locked", "NotReadableError"));
  });
  await drop(page, { name: "locked.csv", mimeType: "text/csv", buffer: Buffer.from("Name,Link") });
  await expect(news.getByText("Couldn't read that file.")).toBeVisible();
  expect(problems).toEqual([]);
});

test("stays quick with a table of 2,100 rows", async ({ page }) => {
  test.setTimeout(300_000);
  await page.addInitScript(() => {
    const slow: number[] = [];
    Object.assign(window, { slow });
    new PerformanceObserver((list) => slow.push(...list.getEntries().map(({ duration }) => duration))).observe({ type: "longtask", buffered: true });
  });
  await open(page);
  await page.evaluate(() => (window as unknown as { slow: number[] }).slow.splice(0));
  const signs = Array.from({ length: 2100 }, (_, at) => `Sign ${at + 1},https://example.com/signs/${at + 1}`);
  await drop(page, { name: "signs.csv", mimeType: "text/csv", buffer: Buffer.from(["Name,Link", ...signs].join("\n")) });
  const state = page.locator(".many-state");
  await expect(state).toContainText("Only the first 2,000 rows are used.");
  await expect(page.getByText(/And 1,?850 more rows, which are not listed here\./)).toBeVisible();
  await expect(state).toContainText("Reading the codes back:");
  const out = stage(page);
  await choose(out, "SVG");
  await out.getByRole("button", { name: "Download ZIP" }).click();
  // Whoever works with the keys can stop it from where they are.
  await expect(out.getByRole("button", { name: "Stop" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(out.getByRole("button", { name: "Download ZIP" })).toBeVisible();
  const began = Date.now();
  const file = await saved(page, () => out.getByRole("button", { name: "Download ZIP" }).click(), 200_000);
  const files = unzip(file.bytes);
  expect(files).toHaveLength(2000);
  expect(files.at(-1)?.name).toBe("Sign 2000.svg");
  await shoot(page, "many-rows.desktop");
  const slow = await page.evaluate(() => (window as unknown as { slow: number[] }).slow);
  console.log(`2,000 codes read back and packed as SVG: ${Date.now() - began} ms; tasks over 50 ms: ${slow.length}, the longest ${Math.round(Math.max(0, ...slow))} ms`);
  expect(Math.max(0, ...slow)).toBeLessThan(1500);
});

test("tests the code with hard photographs and mends what fails", async ({ page }) => {
  await open(page);
  await tab(page, "Test").click();
  await expect(page.getByRole("heading", { name: "All 6 photographs read" })).toBeVisible({ timeout: 40_000 });
  await expect(page.locator(".trial-limit").last()).toHaveText(/Up to \d+%/, { timeout: 40_000 });
  await still(page);
  await shoot(page, "test.desktop");

  // Harder and harder, until it fails and says what would help.
  const harder = page.getByRole("slider", { name: "Make it harder" });
  await page.getByRole("tab", { name: /In the dark/ }).click();
  await harder.press("End");
  const pane = page.getByRole("tabpanel", { name: /In the dark/ });
  await expect(pane.getByText("Fails", { exact: true })).toBeVisible();
  await expect(pane.getByRole("heading", { name: "What to change" })).toBeVisible();

  // Pale squares fail in the dark, and the way out that is offered really works.
  await tab(page, "Code").click();
  const colour = page.getByRole("textbox", { name: "Pattern colour", exact: true });
  await colour.fill("#dadada");
  await colour.blur();
  await tab(page, "Test").click();
  await expect(page.getByRole("heading", { name: /[0-5] of 6 photographs read/ })).toBeVisible({ timeout: 40_000 });
  await page.getByRole("tab", { name: /In the dark/ }).click();
  await expect(page.getByRole("button", { name: "Black on white" })).toBeVisible({ timeout: 30_000 });
  await shoot(page, "test-failed.desktop");
  await page.getByRole("button", { name: "Black on white" }).click();
  await expect(page.getByRole("heading", { name: "All 6 photographs read" })).toBeVisible({ timeout: 40_000 });
});

test("prints a poster, a table tent and stickers with your own words", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  await tab(page, "Print").click();
  await page.getByRole("textbox", { name: "Headline" }).fill("Soup of the day");
  await page.getByRole("textbox", { name: "Line below it" }).fill("It is leek again.");
  await expect(page.getByRole("img", { name: "The sheet: Soup of the day. It is leek again." })).toBeVisible();
  await still(page);
  await settle(page);
  await shoot(page, "print.desktop");
  // Emoji come in many colours, the words of a poster in one.
  await page.getByRole("textbox", { name: "Headline" }).fill("Free coffee ☕ 😀 👋 ❤️");
  await expect(page.getByRole("img", { name: /^The sheet: Free coffee/ })).toBeVisible();
  await page.waitForTimeout(600);
  await shoot(page, "print-emoji.desktop");
  await page.getByRole("textbox", { name: "Headline" }).fill("Soup of the day");
  await expect(page.getByRole("img", { name: "The sheet: Soup of the day. It is leek again." })).toBeVisible();

  const out = stage(page);
  const poster = await saved(page, () => out.getByRole("button", { name: "Download PDF" }).click());
  expect(poster.name).toBe("poster.pdf");
  const text = poster.bytes.toString("latin1");
  expect(text).toContain("/MediaBox [0 0 595.2756 841.8898]");
  // "Soup of the day" in UTF-16, the title of the document
  expect(text).toContain("/Title <FEFF0053006F00750070");
  const svg = await saved(page, () => out.getByRole("button", { name: "Download SVG" }).click());
  expect(svg.bytes.toString()).toContain('width="210mm" height="297mm"');
  expect(await read(page, svg.bytes, "image/svg+xml")).toBe("https://example.com/soup");

  await choose(page, "Table tent");
  await settle(page);
  await shoot(page, "tent.desktop");
  expect((await saved(page, () => out.getByRole("button", { name: "Download PDF" }).click())).name).toBe("table-tent.pdf");

  await choose(page, "Sticker sheet");
  await expect(page.getByText("15 stickers on a sheet")).toBeVisible();
  await settle(page);
  await shoot(page, "stickers.desktop");
  const sheet = await saved(page, () => out.getByRole("button", { name: "Download SVG" }).click());
  expect(sheet.name).toBe("sticker-sheet.svg");
  expect(sheet.bytes.toString().split("<use ").length - 1).toBe(15);
});

test("a see-through code can be scanned on every paper", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  await page.getByRole("checkbox", { name: "Transparent background" }).check();
  await tab(page, "Print").click();
  const out = stage(page);
  for (const paper of ["Yellow", "White", "Black", "Like the code"]) {
    await choose(page, paper);
    const file = await saved(page, () => out.getByRole("button", { name: "Download SVG" }).click());
    expect(await read(page, file.bytes, "image/svg+xml"), paper).toBe("https://example.com/soup");
  }
  await choose(page, "Black");
  await still(page);
  await shoot(page, "print-see-through.desktop");
});

test("makes a code for every row of a table", async ({ page }) => {
  await open(page);
  await tab(page, "Many").click();
  // It opens with an example that is already made and read back.
  await expect(page.getByText("Nine trees of a park, as an example.")).toBeVisible();
  const state = page.locator(".many-state");
  await expect(state).toHaveText("9 codes made and read back.", { timeout: 40_000 });
  await page.getByRole("button", { name: "Eaten by the goat" }).click();
  expect(await readScreen(page)).toBe("https://example.com/trees/goat");
  await still(page);
  await shoot(page, "many.desktop");
  const out = stage(page);
  const file = await saved(page, () => out.getByRole("button", { name: "Download ZIP" }).click());
  expect(file.name).toBe("qr-codes.zip");
  const files = unzip(file.bytes);
  expect(files.map(({ name }) => name)).toContain("Gerald's favourite.png");
  // The verdicts stay while the size of the pictures changes, for no camera sees that.
  await tab(page, "Code").click();
  await out.getByRole("spinbutton", { name: "Size" }).fill("300");
  await tab(page, "Many").click();
  await expect(state).toHaveText("9 codes made and read back.", { timeout: 400 });
  expect(files).toHaveLength(9);
  expect(await read(page, files[7].bytes)).toBe("https://example.com/trees/goat");
  const sheet = await saved(page, () => out.getByRole("button", { name: "Download sticker sheet" }).click());
  expect(sheet.name).toBe("sticker-sheet.pdf");
  expect(sheet.bytes.subarray(0, 5).toString()).toBe("%PDF-");

  // A file of one's own, with a row that cannot work.
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open a CSV file" }).click()]);
  await chooser.setFiles({ name: "rooms.csv", mimeType: "text/csv", buffer: Buffer.from("Name;Link\nKitchen;example.com/kitchen\nCellar;not a link\n") });
  await expect(state).toContainText("1 code made and read back.", { timeout: 40_000 });
  await expect(state.getByText("1 row needs a look.")).toBeVisible();
  await expect(page.getByText("Enter a valid web address, e.g. example.com/page.")).toBeVisible();

  // Emptied by mistake, taken back, and still there after a reload.
  const table = page.getByRole("textbox", { name: "Your table" });
  await page.getByRole("button", { name: "Empty it" }).click();
  await expect(table).toHaveValue("");
  await expect(page.getByText("Your codes will show here, one for every row.").first()).toBeVisible();
  await still(page);
  await shoot(page, "many-empty.desktop");
  await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).click();
  await expect(table).toHaveValue(/Kitchen/);
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await tab(page, "Many").click();
  await expect(table).toHaveValue(/Kitchen/);
});

test("files of a table hold only codes that have been read back, and say what is missing", async ({ page }) => {
  test.setTimeout(120_000);
  await open(page);
  await tab(page, "Many").click();
  const signs = Array.from({ length: 300 }, (_, at) => `Sign ${at + 1},${at === 270 ? "not a link" : `https://example.com/signs/${at + 1}`}`);
  await page.getByRole("textbox", { name: "Your table" }).fill(["Name,Link", ...signs].join("\n"));
  const out = stage(page);
  const left = "1 row is left out: it has a mistake, or its code can't be read.";
  await expect(out.getByText(left)).toBeVisible();
  await choose(out, "SVG");
  const file = await saved(page, () => out.getByRole("button", { name: "Download ZIP" }).click(), 60_000);
  // The file has been waiting for the last verdict, not the other way round.
  await expect(page.locator(".many-state")).toContainText("299 codes made and read back.", { timeout: 500 });
  const names = unzip(file.bytes).map(({ name }) => name);
  expect(names).toHaveLength(299);
  expect(names).not.toContain("Sign 271.svg");
  await expect(page.locator(".k-toasts").getByText(left)).toBeVisible();
  // It stands far below the rows that are listed, but it can be found.
  await expect(page.getByRole("button", { name: "Sign 271", exact: true })).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Show only the rows that need a look" }).check();
  await expect(page.getByRole("button", { name: "Sign 271", exact: true })).toBeVisible();
  await expect(page.locator(".many-table tbody tr")).toHaveCount(1);
  await shoot(page, "many-left-out.desktop");

  // In a design that no camera reads there is no file at all, but a reason.
  await tab(page, "Code").click();
  const colour = page.getByRole("textbox", { name: "Pattern colour", exact: true });
  const ground = page.getByRole("textbox", { name: "Background colour", exact: true });
  await colour.fill("#fafafa");
  await ground.fill("#ffffff");
  await ground.blur();
  await tab(page, "Many").click();
  await out.getByRole("button", { name: "Download ZIP" }).click();
  await expect(page.locator(".k-toasts").getByText("The codes can't be read in this design.")).toBeVisible({ timeout: 90_000 });
});

test("reads lists and tables the way other programs write them", async ({ page }) => {
  await open(page);
  await tab(page, "Many").click();
  const table = page.getByRole("textbox", { name: "Your table" });
  const state = page.locator(".many-state");
  const heading = page.getByRole("checkbox", { name: "The first row is a heading" });
  // The first line of a plain list is a code like the others, unless somebody says that it is not.
  await table.fill("example.com/a\nexample.com/b\nexample.com/c");
  await expect(state).toHaveText("3 codes made and read back.", { timeout: 20_000 });
  await expect(heading).not.toBeChecked();
  await heading.check();
  await expect(state).toHaveText("2 codes made and read back.", { timeout: 20_000 });
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(heading).toBeChecked();

  // A password in a column nobody knows by name is asked for. Without it the code would open an unlocked network.
  await table.fill("Netz;Schlüsselwort\nKüche;leek & potato\nKeller;12345678");
  await page.getByRole("combobox", { name: "What each code opens" }).selectOption({ label: "Wi-Fi" });
  await expect(state).toContainText("No row can become a code yet.");
  await expect(page.getByText("Choose the column that holds the password.").first()).toBeVisible();
  await page.getByRole("combobox", { name: "Password" }).selectOption({ label: "Schlüsselwort" });
  await expect(state).toHaveText("2 codes made and read back.", { timeout: 20_000 });
  expect(await readScreen(page)).toBe("WIFI:T:WPA;S:Küche;P:leek & potato;;");
  await still(page);
  await shoot(page, "many-wifi.desktop");
});

test.describe("in New York", () => {
  test.use({ timezoneId: "America/New_York" });
  test("events keep their hour, and the page says by which clock", async ({ page }) => {
    await open(page);
    await choose(page, "Event");
    const note = page.getByText("Times are in Eastern Time. Phones elsewhere show the event in their own time.");
    await expect(note).toBeVisible();
    await page.getByRole("checkbox", { name: "All-day event" }).check();
    await expect(note).toHaveCount(0);

    await tab(page, "Many").click();
    await page.getByRole("textbox", { name: "Your table" }).fill("Title,Date,Start,End\nChoir practice,5/16/2027,2:30 PM,4 PM\nLeek harvest,1/20/2027,14:30,16:00\nMoon watching,2/30/2027,21:00,22:00");
    await page.getByRole("combobox", { name: "What each code opens" }).selectOption({ label: "Event" });
    const state = page.locator(".many-state");
    await expect(state).toContainText("2 codes made and read back.", { timeout: 20_000 });
    await expect(state).toContainText("1 row needs a look.");
    await expect(page.locator(".many-table")).toContainText(/May 16, 2027, 2:30\s–\s4:00\sPM/);
    await expect(note).toBeVisible();
    await still(page);
    await shoot(page, "many-events.desktop");
    // 2:30 PM in New York is 18:30 in world time in May, and 19:30 in January.
    expect(await readScreen(page)).toContain("DTSTART:20270516T183000Z\nDTEND:20270516T200000Z");
    await page.getByRole("button", { name: "Leek harvest" }).click();
    expect(await readScreen(page)).toContain("DTSTART:20270120T193000Z\nDTEND:20270120T210000Z");
  });
});

test("the table has steps of its own", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  await tab(page, "Many").click();
  const [undo, redo] = ["Undo", "Redo"].map((name) => page.locator(".tools").getByRole("button", { name }));
  const table = page.getByRole("textbox", { name: "Your table" });
  const kind = page.getByRole("combobox", { name: "What each code opens" });
  await expect(undo).toBeDisabled();
  await table.fill("Name,Link\nKitchen,example.com/kitchen");
  await kind.selectOption({ label: "Text" });
  await undo.click();
  await expect(kind).toHaveValue("url");
  await undo.click();
  await expect(table).toHaveValue(/Eaten by the goat/);
  await expect(undo).toBeDisabled();
  await redo.click();
  await expect(table).toHaveValue(/Kitchen/);
  await undo.click();
  // What has been taken back does not return with the next visit, and the code has not been touched by any of this.
  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(field(page)).toHaveValue("example.com/soup");
  await expect(table).toHaveValue(/Eaten by the goat/);
});

test("says what is missing, but scolds nobody early", async ({ page }) => {
  await open(page);
  await choose(page, "Wi-Fi");
  await page.getByRole("textbox", { name: "Network name (SSID)" }).fill("Slow but kind");
  const words = "Password is required for secured networks.";
  const [beside, below] = [stage(page).locator(".export .note"), page.locator(".content .error")];
  await expect(beside).toHaveText(words);
  await expect(below).toHaveCount(0);
  const password = page.getByRole("textbox", { name: "Password" });
  await password.focus();
  await password.blur();
  await expect(below).toHaveText(words);
  await expect(password).toHaveAttribute("aria-invalid", "true");
  await bring(page, page.locator("#studio"));
  await shoot(page, "missing.desktop");
  await password.fill("please-be-patient");
  await expect(below).toHaveCount(0);
  await expect(beside).toHaveCount(0);
});

test("reads a code from a picture and gives it a new look", async ({ page }) => {
  await open(page);
  await choose(page, "Wi-Fi");
  await expect(stage(page).getByText("An example", { exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Network name (SSID)" }).fill("Slow but kind");
  await page.getByRole("textbox", { name: "Password" }).fill("please-be-patient");
  const old = await saved(page, () => stage(page).getByRole("button", { name: "Download PNG" }).click());
  expect(await read(page, old.bytes)).toBe("WIFI:T:WPA;S:Slow but kind;P:please-be-patient;;");

  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Website" })).toBeChecked();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Read a code from a picture" }).click()]);
  await chooser.setFiles({ name: "photo.png", mimeType: "image/png", buffer: old.bytes });
  await expect(page.getByRole("textbox", { name: "Network name (SSID)" })).toHaveValue("Slow but kind");
  // What was said before about starting anew gives way to the news.
  await expect(page.locator(".k-toasts").getByText("Read the code")).toBeVisible();
  await shoot(page, "read.desktop");
  await expect(page.locator(".k-toasts").getByText("Started a new code")).toHaveCount(0);
  await choose(page, "Sunset");
  expect(await readScreen(page)).toBe("WIFI:T:WPA;S:Slow but kind;P:please-be-patient;;");
  await bring(page, page.locator("#studio"));
  await shoot(page, "read-and-restyled.desktop");

  // A picture without a code says so.
  const [again] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Read a code from a picture" }).click()]);
  await again.setFiles(samples.image());
  await expect(page.getByText("No code found in this picture")).toBeVisible({ timeout: 20_000 });
});

/** Fields too narrow for what belongs in them: the example, the chosen security, a date. */
const cramped = (page: Page) =>
  page.locator(".fields").evaluate((box) => {
    const pen = document.createElement("canvas").getContext("2d") as CanvasRenderingContext2D;
    return [...box.querySelectorAll<HTMLInputElement | HTMLSelectElement>("input, select")].flatMap((field) => {
      const { fontWeight, fontSize, fontFamily, paddingLeft, paddingRight } = getComputedStyle(field);
      const dated = field.type.startsWith("date");
      const text = field instanceof HTMLSelectElement ? field.selectedOptions[0].text : dated ? "12/22/2026, 09:00 PM" : field.placeholder;
      pen.font = `${fontWeight} ${fontSize} ${fontFamily}`;
      const [wanted, room] = [pen.measureText(text).width, field.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight) - (dated ? 22 : 0)];
      return wanted > room ? [`"${text}" needs ${Math.round(wanted)} px and has ${Math.round(room)}`] : [];
    });
  });

/** How many pixels of a code or its empty border lie under the label of an example. */
const covered = (page: Page) =>
  page.locator(".sheet").evaluate((sheet) => {
    const [label, picture] = [".example", ".picture"].map((name) => sheet.querySelector(name)?.getBoundingClientRect());
    return label && picture ? Math.max(0, Math.round(picture.bottom - label.top)) : 0;
  });

test("all ten kinds have fields that hold what belongs in them", async ({ page }) => {
  for (const size of ["desktop", "phone"] as const) {
    await open(page, size);
    for (const kind of ["Website", "Text", "Wi-Fi", "Email", "Phone", "SMS", "WhatsApp", "Contact", "Location", "Event"]) {
      await choose(page, kind);
      expect(await cramped(page), `${kind}, ${size}`).toEqual([]);
      if (kind !== "Contact" && kind !== "Event") continue;
      await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
      await still(page);
      expect(await covered(page), `${kind}, ${size}, large`).toBe(0);
      if (kind === "Contact") await shoot(page, `example.${size}`);
      await bring(page, page.locator("#studio"));
      expect(await covered(page), `${kind}, ${size}, small`).toBe(0);
      await shoot(page, `${kind.toLowerCase()}.${size}`);
    }
    expect(await overflow(page)).toEqual([]);
  }
});

test("a logo never covers more than the code can repair", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Upload logo" }).click()]);
  await chooser.setFiles(samples.svg());
  await expect(page.getByText("Logo added", { exact: true })).toBeVisible();
  await expect(page.getByText(/Hides \d+ of the \d+ bytes the code can repair\./)).toBeVisible();
  // It comes in at a size that needs no warning. Made too large it gets one, with a way out that settles it.
  const warning = page.getByRole("button", { name: "The logo uses up the reserve" });
  await expect(warning).toHaveCount(0);
  await page.getByRole("slider", { name: "Logo size" }).press("End");
  await expect(warning.first()).toBeVisible();
  expect(await readScreen(page)).toBe("https://example.com/soup");
  await page.getByRole("button", { name: "Make the logo smaller" }).last().click();
  await expect(warning).toHaveCount(0);
  await page.getByRole("heading", { name: "Logo", exact: true }).scrollIntoViewIfNeeded();
  await settle(page);
  await shoot(page, "logo.desktop");
  const file = await saved(page, () => stage(page).getByRole("button", { name: "Download PNG" }).click());
  expect(await read(page, file.bytes)).toBe("https://example.com/soup");
});

test("keeps designs under a name", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  await page.getByRole("button", { name: "Saved designs" }).click();
  const box = page.getByRole("dialog", { name: "Saved designs" });
  await expect(box.getByText("Nothing saved yet.")).toBeVisible();
  await box.getByRole("textbox", { name: "Name" }).fill("Kitchen door");
  await box.getByRole("button", { name: "Save design" }).click();
  await expect(box.getByRole("heading", { name: "Kitchen door" })).toBeVisible();
  await box.getByRole("button", { name: "Duplicate" }).click();
  await expect(box.getByRole("listitem")).toHaveCount(2);
  await shoot(page, "saved.desktop");
  await box.getByRole("button", { name: "Delete" }).first().click();
  await expect(box.getByText("Deleted Kitchen door (copy)")).toBeVisible();
  await expect(box.getByText("Saved Kitchen door (copy)")).toHaveCount(0);
  await expect(box.getByRole("button", { name: "Undo" })).toBeFocused();
  await shoot(page, "saved-deleted.desktop");
  await page.keyboard.press("Enter");
  await expect(box.getByRole("button", { name: "Delete" })).toHaveCount(2);
  await expect(box.getByRole("button", { name: "Delete" }).first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(box).toBeHidden();
  await field(page).fill("example.com/bread");
  await page.reload();
  await settle(page);
  await page.getByRole("button", { name: "Saved designs" }).click();
  await box.getByRole("button", { name: "Open Kitchen door", exact: true }).click();
  await expect(field(page)).toHaveValue("example.com/soup");
});

test("ten posters hang on the page, and every code on them works", async ({ page }) => {
  await open(page);
  const bills = page.locator(".bill");
  await expect(bills).toHaveCount(posters.length);
  for (const [at, { headline }] of posters.entries()) {
    const picture = bills.nth(at).locator("svg");
    await picture.scrollIntoViewIfNeeded();
    const text = await read(page, await picture.screenshot());
    expect(text, headline).toBeTruthy();
  }
  await page.locator("#posters").evaluate((row) => row.scrollTo({ left: 0, behavior: "instant" }));
  await bring(page, page.locator("#types"));
  await shoot(page, "posters.desktop");
  await expect(page.getByRole("button", { name: "Previous posters" })).toBeDisabled();
  await page.getByRole("button", { name: "Next posters" }).click();
  await expect(page.getByRole("button", { name: "Previous posters" })).toBeEnabled();
  await expect.poll(() => page.locator("#posters").evaluate((row) => row.scrollLeft)).toBeGreaterThan(300);
  await page.getByRole("button", { name: "Start with this" }).nth(1).click();
  await expect(page.getByRole("textbox", { name: "Network name (SSID)" })).toHaveValue("Slow but kind");
  // It took the place of what was there, which can be had back.
  await page.locator(".k-toasts").getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("radio", { name: "Website" })).toBeChecked();
});

test("the street shows how far a printed code reaches", async ({ page }) => {
  await open(page);
  const person = page.getByRole("slider", { name: "Distance to the code" });
  await bring(page, page.locator(".street"));
  await shoot(page, "street.desktop");
  await expect(person).toHaveAttribute("aria-valuetext", /^3\sm$/);
  const box = await person.boundingBox();
  if (!box) throw new Error("nobody on the street");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 420, box.y + 40, { steps: 8 });
  await page.mouse.up();
  const far = Number(await person.getAttribute("aria-valuenow"));
  expect(far).toBeGreaterThan(4);
  await expect(page.locator(".street").getByRole("spinbutton", { name: "Distance in metres" })).toHaveValue(String(far));
  await shoot(page, "street-far.desktop");
});

test("can be used without a mouse", async ({ page }) => {
  await open(page);
  await page.keyboard.press("/");
  await expect(field(page)).toBeFocused();
  await page.keyboard.type("example.com/soup");
  expect(await readScreen(page)).toBe("https://example.com/soup");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("spinbutton", { name: "Distance in metres" }).first()).toBeFocused();
  await page.keyboard.type("6");
  // Twice as far needs a code about twice as wide.
  await expect.poll(async () => Number(await page.getByRole("spinbutton", { name: "Printed width in centimetres" }).first().inputValue())).toBeGreaterThan(20);
  const file = await saved(page, () => page.keyboard.press("ControlOrMeta+s"));
  expect(file.name).toBe("example.com-soup.png");

  await tab(page, "Code").focus();
  await page.keyboard.press("ArrowRight");
  await expect(tab(page, "Test")).toBeFocused();
  await expect(tab(page, "Test")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Alt+3");
  await expect(tab(page, "Print")).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Alt+1");

  const person = page.getByRole("slider", { name: "Distance to the code" });
  await person.focus();
  await still(page);
  const before = Number(await person.getAttribute("aria-valuenow"));
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect.poll(async () => Number(await person.getAttribute("aria-valuenow"))).toBeGreaterThan(before);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(person).toHaveAttribute("aria-valuenow", String(before));
});

test("works on a phone from the first link to the file", async ({ page }) => {
  const problems = watch(page);
  await open(page, "phone");
  await field(page).fill("example.com/soup");
  expect(await readScreen(page)).toBe("https://example.com/soup");
  await shoot(page, "typed.phone");

  // The code goes along as a bar at the top.
  await bring(page, page.locator("#studio"));
  const bar = stage(page);
  await expect(bar.locator(".bar-note")).toContainText("Reads from about");
  await expect(bar.locator(".bar-note")).toBeVisible();
  expect((await bar.boundingBox())?.y).toBe(0);
  expect((await bar.boundingBox())?.height).toBeLessThan(120);
  await shoot(page, "code.phone");
  const file = await saved(page, () => bar.getByRole("button", { name: "Download PNG" }).click());
  expect(await read(page, file.bytes)).toBe("https://example.com/soup");

  await tab(page, "Test").click();
  await expect(page.getByRole("heading", { name: "All 6 photographs read" })).toBeVisible({ timeout: 40_000 });
  await still(page);
  await shoot(page, "test.phone");
  // The button in the bar always makes what the open tab is about.
  await tab(page, "Print").click();
  await page.getByRole("textbox", { name: "Headline" }).fill("Soup of the day");
  await expect(bar.getByRole("img", { name: /^The sheet: Soup of the day/ })).toBeVisible();
  expect((await saved(page, () => bar.getByRole("button", { name: "Download PDF" }).click())).name).toBe("poster.pdf");
  const sheet = page.locator(".page-here");
  await sheet.getByRole("button", { name: "Download PDF" }).scrollIntoViewIfNeeded();
  await still(page);
  await shoot(page, "print.phone");
  expect((await saved(page, () => sheet.getByRole("button", { name: "Download PDF" }).click())).name).toBe("poster.pdf");
  await tab(page, "Many").click();
  await expect(page.locator(".many-state")).toHaveText("9 codes made and read back.", { timeout: 40_000 });
  await still(page);
  await shoot(page, "many.phone");
  await choose(page.locator(".page-here"), "SVG");
  const all = await saved(page, () => bar.getByRole("button", { name: "Download ZIP" }).click());
  expect(unzip(all.bytes).map(({ name }) => name)).toContain("Old oak.svg");
  expect(await overflow(page)).toEqual([]);

  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(field(page)).toHaveValue("example.com/soup");
  expect(problems).toEqual([]);
});

test("the header of a phone reads name, language, theme, menu, Loadout, down to the smallest", async ({ page }) => {
  const header = page.locator("header.top");
  for (const width of [390, 360, 320]) {
    await page.setViewportSize({ width, height: 700 });
    await page.goto("/");
    await settle(page);
    const parts = [header.getByRole("link", { name: "QRStudio" }).first(), header.locator(".ld-lang:visible"), header.getByRole("button", { name: "Change between light and dark" }), header.getByRole("button", { name: "Open menu" }), header.locator(".k-loadout")];
    let end = 0;
    for (const part of parts) {
      const box = await part.boundingBox();
      expect(box?.x, `${width} px`).toBeGreaterThanOrEqual(end - 0.5);
      end = (box?.x ?? 0) + (box?.width ?? 0);
    }
    expect(end).toBeLessThanOrEqual(width);
    expect(await overflow(page)).toEqual([]);
    await header.getByRole("button", { name: "Open menu" }).click();
    await expect(header.getByRole("link", { name: "FAQ" })).toBeVisible();
    await expect(header.getByRole("link", { name: "Classic design" })).toBeVisible();
    await shoot(page, `menu.${width}`);
  }
  await header.getByRole("link", { name: "FAQ" }).click();
  await page.waitForURL("**/faq/");
  await expect(header.getByRole("link", { name: "FAQ" })).toBeHidden();
});

/** Rows of choices whose last line is not full, by their legend. */
const ragged = (page: Page) =>
  page.locator(".choices-tiles").evaluateAll((sets) =>
    sets.flatMap((set) => {
      const lines = [...set.querySelectorAll<HTMLElement>(".choice")].reduce((all, { offsetTop }) => all.set(offsetTop, (all.get(offsetTop) ?? 0) + 1), new Map<number, number>());
      const counts = [...lines.values()];
      return new Set(counts).size > 1 ? [`${set.querySelector("legend")?.textContent}: ${counts.join(" + ")}`] : [];
    }),
  );

for (const [width, height] of [[1920, 1080], [1024, 768], [768, 1024], [360, 740]] as const) {
  test(`looks right at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settle(page);
    await shoot(page, `top.${width}`);
    // The whole poster is on the first screen, down to its button. Small phones have to scroll a little.
    if (width > 360) await expect(page.locator(".hero-do .btn")).toBeInViewport({ ratio: 1 });
    await bring(page, page.locator("#studio"));
    await shoot(page, `studio.${width}`);
    expect(await overflow(page)).toEqual([]);
    expect(await ragged(page)).toEqual([]);
    await page.keyboard.press("Alt+3");
    await expect(page.locator(".page:visible").first()).toBeVisible();
    await still(page);
    await shoot(page, `print.${width}`);
    expect(await overflow(page)).toEqual([]);
    expect(await ragged(page)).toEqual([]);
  });
}

for (const lang of ["de", "ar", "ja"]) {
  test(`speaks ${lang}`, async ({ page }) => {
    for (const size of ["desktop", "phone"] as const) {
      await open(page, size, `/?lang=${lang}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
      await settle(page, 400);
      await shoot(page, `top-${lang}.${size}`);
      expect(await readScreen(page)).toBe(home);
      await bring(page, page.locator("#studio"));
      await shoot(page, `studio-${lang}.${size}`);
      expect(await ragged(page), size).toEqual([]);
      await page.keyboard.press("Alt+3");
      await expect(page.locator(".page:visible").first()).toBeVisible();
      await still(page);
      await shoot(page, `print-${lang}.${size}`);
      expect(await ragged(page), size).toEqual([]);
    }
  });
}

test("looks right at night, on a phone and on a page that is not there", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  for (const size of ["desktop", "phone"] as const) {
    await open(page, size);
    for (const part of ["#studio", ".street", "#types"]) {
      await bring(page, page.locator(part));
      await shoot(page, `night-${part.replace(/\W/g, "")}.${size}`);
    }
    await page.goto("/there-is-nothing-here/");
    await settle(page);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    await shoot(page, `lost.${size}`);
  }
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/there-is-nothing-here/");
  await settle(page);
  // The hole in the code on this page is real, and so is the way back.
  expect(await read(page, await page.locator(".lost svg").last().screenshot())).toBe(home);
  await open(page, "phone");
  for (const part of [".street", "#types"]) {
    await bring(page, page.locator(part));
    await shoot(page, `${part.replace(/\W/g, "")}.phone`);
  }
});
