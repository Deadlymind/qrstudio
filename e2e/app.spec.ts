// What people do with this app, from the first link to the printed sheet.
import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";
import jsQR from "jsqr";
import { samples as posters } from "../src/qr/samples";
import { samples } from "./samples";
import { overflow, settle, shoot, sizes, watch } from "./site";

type Saved = { name: string; bytes: Buffer };

/** What a decoder reads in a picture; the browser only turns the file into pixels. */
async function read(page: Page, bytes: Buffer, type = "image/png"): Promise<string | null> {
  const { width, height, data } = await page.evaluate(
    async ({ source, type }) => {
      const image = new Image();
      image.src = URL.createObjectURL(new Blob([Uint8Array.from(atob(source), (letter) => letter.charCodeAt(0))], { type }));
      await image.decode();
      const scale = Math.min(1, 1000 / Math.max(image.naturalWidth, image.naturalHeight));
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

async function saved(page: Page, action: () => Promise<unknown>): Promise<Saved> {
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), action()]);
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
const field = (page: Page) => page.getByRole("textbox", { name: "Type a link" });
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
    expect(await read(other, picture)).toBe("https://qrstudio.deadlymind.com");
    await other.close();
    await expect(page.locator(".hero .reach")).toContainText("Reads from about");
  });
});

test("a link becomes a code with every key, undo takes it back, a reload keeps it", async ({ page }) => {
  const problems = watch(page);
  await open(page);
  expect(await readScreen(page)).toBe("https://qrstudio.deadlymind.com");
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
  await page.getByRole("radio", { name: "Dots", exact: true }).check({ force: true });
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

test("downloads what is on the screen in five formats", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  const first = await saved(page, () => page.locator(".hero").getByRole("button", { name: "Download PNG" }).click());
  expect(first.name).toBe("example.com-soup.png");
  expect(first.bytes.readUInt32BE(16)).toBe(1024);
  expect(await read(page, first.bytes)).toBe("https://example.com/soup");

  await page.locator("#studio").scrollIntoViewIfNeeded();
  await page.getByRole("heading", { name: "Make it yours" }).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 900);
  const out = stage(page);
  await expect(out.getByRole("button", { name: "Download PNG" })).toBeVisible();
  await out.getByRole("spinbutton", { name: "Size" }).fill("300");
  for (const [format, ending, type] of [["PNG", "png", "image/png"], ["SVG", "svg", "image/svg+xml"], ["JPEG", "jpg", "image/jpeg"], ["WebP", "webp", "image/webp"]]) {
    await out.getByText(format, { exact: true }).click();
    const file = await saved(page, () => out.getByRole("button", { name: `Download ${format}` }).click());
    expect(file.name).toBe(`example.com-soup.${ending}`);
    expect(await read(page, file.bytes, type), format).toBe("https://example.com/soup");
    if (format === "PNG") expect(file.bytes.readUInt32BE(16)).toBe(300);
    if (format === "SVG") {
      expect(file.bytes.toString()).toContain('width="300"');
      expect(file.bytes.length).toBeLessThan(6000);
    }
  }
  await out.getByText("PDF", { exact: true }).click();
  await out.getByRole("spinbutton", { name: "Width", exact: true }).fill("10");
  const pdf = await saved(page, () => out.getByRole("button", { name: "Download PDF" }).click());
  expect(pdf.name).toBe("example.com-soup.pdf");
  expect(pdf.bytes.toString("latin1")).toContain("/MediaBox [0 0 283.4646 283.4646]");
  await shoot(page, "code.desktop");
});

test("tests the code with hard photographs and mends what fails", async ({ page }) => {
  await open(page);
  await tab(page, "Test").click();
  await expect(page.getByRole("heading", { name: "All 6 photographs read" })).toBeVisible({ timeout: 40_000 });
  await expect(page.locator(".trial-limit").last()).toHaveText(/Up to \d+%/, { timeout: 40_000 });
  await shoot(page, "test.desktop");

  // Harder and harder, until it fails and says what would help.
  const harder = page.getByRole("slider", { name: "Make it harder" });
  await page.getByRole("tab", { name: /In the dark/ }).click();
  await harder.press("End");
  const pane = page.getByRole("tabpanel", { name: /In the dark/ });
  await expect(pane.getByText("Does not read")).toBeVisible();
  await expect(pane.getByRole("heading", { name: "What to change" })).toBeVisible();

  // Pale squares fail in the dark, and the way out that is offered really works.
  await tab(page, "Code").click();
  const colour = page.getByRole("group", { name: "Pattern" }).last().locator("..").getByRole("textbox", { name: "Colour" });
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
  await settle(page);
  await shoot(page, "print.desktop");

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

  await page.getByText("Table tent", { exact: true }).click();
  await settle(page);
  await shoot(page, "tent.desktop");
  expect((await saved(page, () => out.getByRole("button", { name: "Download PDF" }).click())).name).toBe("table-tent.pdf");

  await page.getByText("Sticker sheet", { exact: true }).click();
  await expect(page.getByText("15 stickers on a sheet")).toBeVisible();
  await settle(page);
  await shoot(page, "stickers.desktop");
  const sheet = await saved(page, () => out.getByRole("button", { name: "Download SVG" }).click());
  expect(sheet.name).toBe("sticker-sheet.svg");
  expect(sheet.bytes.toString().split("<use ").length - 1).toBe(15);
});

test("makes a code for every row of a table", async ({ page }) => {
  await open(page);
  await tab(page, "Many").click();
  await shoot(page, "many-empty.desktop");
  await page.getByRole("button", { name: "Try it with the trees of a park" }).click();
  await expect(page.getByText("9 codes made and read back.")).toBeVisible({ timeout: 40_000 });
  await page.getByRole("button", { name: "Eaten by the goat" }).click();
  expect(await readScreen(page)).toBe("https://example.com/trees/goat");
  await shoot(page, "many.desktop");
  const out = stage(page);
  const file = await saved(page, () => out.getByRole("button", { name: "Download ZIP" }).click());
  expect(file.name).toBe("qr-codes.zip");
  const files = unzip(file.bytes);
  expect(files.map(({ name }) => name)).toContain("Gerald's favourite.png");
  expect(files).toHaveLength(9);
  expect(await read(page, files[7].bytes)).toBe("https://example.com/trees/goat");
  const sheet = await saved(page, () => out.getByRole("button", { name: "Download sticker sheet" }).click());
  expect(sheet.name).toBe("sticker-sheet.pdf");
  expect(sheet.bytes.subarray(0, 5).toString()).toBe("%PDF-");

  // A file of one's own, with a row that cannot work.
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open a CSV file" }).click()]);
  await chooser.setFiles({ name: "rooms.csv", mimeType: "text/csv", buffer: Buffer.from("Name;Link\nKitchen;example.com/kitchen\nCellar;not a link\n") });
  await expect(page.getByText("1 code made and read back. 1 row needs a look.")).toBeVisible({ timeout: 40_000 });
  await expect(page.getByText("Enter a valid web address, e.g. example.com/page.")).toBeVisible();
});

test("reads a code from a picture and gives it a new look", async ({ page }) => {
  await open(page);
  await page.getByText("Wi-Fi", { exact: true }).click();
  await expect(page.getByText("An example, until the fields have something in them")).toBeVisible();
  await page.getByRole("textbox", { name: "Network name (SSID)" }).fill("Slow but kind");
  await page.getByRole("textbox", { name: "Password" }).fill("please-be-patient");
  const old = await saved(page, () => page.locator(".hero").getByRole("button", { name: "Download PNG" }).click());
  expect(await read(page, old.bytes)).toBe("WIFI:T:WPA;S:Slow but kind;P:please-be-patient;;");

  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Website" })).toBeChecked();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Read a code from a picture" }).click()]);
  await chooser.setFiles({ name: "photo.png", mimeType: "image/png", buffer: old.bytes });
  await expect(page.getByRole("textbox", { name: "Network name (SSID)" })).toHaveValue("Slow but kind");
  await page.getByText("Sunset", { exact: true }).click();
  expect(await readScreen(page)).toBe("WIFI:T:WPA;S:Slow but kind;P:please-be-patient;;");
  await shoot(page, "read-and-restyled.desktop");

  // A picture without a code says so.
  const [again] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Read a code from a picture" }).click()]);
  await again.setFiles(samples.image());
  await expect(page.getByText("No code found in this picture")).toBeVisible({ timeout: 20_000 });
});

test("a logo never covers more than the code can repair", async ({ page }) => {
  await open(page);
  await field(page).fill("example.com/soup");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Upload logo" }).click()]);
  await chooser.setFiles(samples.svg());
  await expect(page.getByText("Logo added", { exact: true })).toBeVisible();
  await page.getByRole("slider", { name: "Logo size" }).press("End");
  await expect(page.getByText(/Hides \d+ of the \d+ bytes the code can repair\./)).toBeVisible();
  expect(await readScreen(page)).toBe("https://example.com/soup");
  await page.getByRole("heading", { name: "Logo", exact: true }).scrollIntoViewIfNeeded();
  await settle(page);
  await shoot(page, "logo.desktop");
  const file = await saved(page, () => page.locator(".hero").getByRole("button", { name: "Download PNG" }).click());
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
  await expect(box.getByRole("listitem")).toHaveCount(1);
  await page.getByRole("button", { name: "Undo" }).last().click();
  await expect(box.getByRole("listitem")).toHaveCount(2);
  await page.keyboard.press("Escape");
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
  await page.locator("#types").scrollIntoViewIfNeeded();
  await settle(page);
  await shoot(page, "posters.desktop");
  await page.getByRole("button", { name: "Start with this" }).nth(1).click();
  await expect(page.getByRole("textbox", { name: "Network name (SSID)" })).toHaveValue("Slow but kind");
});

test("the street shows how far a printed code reaches", async ({ page }) => {
  await open(page);
  const person = page.getByRole("slider", { name: "Distance to the code" });
  await person.scrollIntoViewIfNeeded();
  await settle(page);
  await shoot(page, "street.desktop");
  await expect(person).toHaveAttribute("aria-valuetext", "3 m");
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
  await page.getByRole("heading", { name: "Make it yours" }).scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);
  await settle(page);
  const bar = stage(page);
  await expect(bar.getByText("Reads from about")).toBeVisible();
  expect((await bar.boundingBox())?.y).toBe(0);
  expect((await bar.boundingBox())?.height).toBeLessThan(120);
  await shoot(page, "code.phone");
  const file = await saved(page, () => bar.getByRole("button", { name: "Download PNG" }).click());
  expect(await read(page, file.bytes)).toBe("https://example.com/soup");

  await tab(page, "Test").click();
  await expect(page.getByRole("heading", { name: "All 6 photographs read" })).toBeVisible({ timeout: 40_000 });
  await shoot(page, "test.phone");
  await tab(page, "Print").click();
  await page.getByRole("textbox", { name: "Headline" }).fill("Soup of the day");
  const sheet = page.locator(".page-here");
  await sheet.getByRole("button", { name: "Download PDF" }).scrollIntoViewIfNeeded();
  await settle(page);
  await shoot(page, "print.phone");
  expect((await saved(page, () => sheet.getByRole("button", { name: "Download PDF" }).click())).name).toBe("poster.pdf");
  await tab(page, "Many").click();
  await page.getByRole("button", { name: "Try it with the trees of a park" }).click();
  await expect(page.getByText("9 codes made and read back.")).toBeVisible({ timeout: 40_000 });
  await shoot(page, "many.phone");
  expect(await overflow(page)).toEqual([]);

  await page.waitForTimeout(1200);
  await page.reload();
  await settle(page);
  await expect(field(page)).toHaveValue("example.com/soup");
  expect(problems).toEqual([]);
});

for (const [width, height] of [[1920, 1080], [1024, 768], [768, 1024], [360, 740]] as const) {
  test(`looks right at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await settle(page);
    await shoot(page, `top.${width}`);
    await page.locator("#studio").evaluate((element) => element.scrollIntoView());
    await settle(page);
    await shoot(page, `studio.${width}`);
    expect(await overflow(page)).toEqual([]);
  });
}

for (const lang of ["de", "ar", "ja"]) {
  test(`speaks ${lang}`, async ({ page }) => {
    for (const size of ["desktop", "phone"] as const) {
      await open(page, size, `/?lang=${lang}`);
      await page.waitForFunction((wanted) => document.documentElement.lang === wanted, lang);
      await settle(page, 400);
      await shoot(page, `top-${lang}.${size}`);
      expect(await readScreen(page)).toBe("https://qrstudio.deadlymind.com");
      await page.locator("#studio").evaluate((element) => element.scrollIntoView());
      await settle(page);
      await shoot(page, `studio-${lang}.${size}`);
    }
  });
}
