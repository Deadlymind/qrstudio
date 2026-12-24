// The first look on a PC: the scripts of the page are not awake yet, and a scrollbar takes its share of the width.
// All other tests run in a Chrome that hides its scrollbars. There `100vw` is as wide as the page, here it is 15 pixels more.
import { expect, test, type Browser } from "@playwright/test";

test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

async function look(browser: Browser, address: string, width: number, awake: boolean) {
  const context = await browser.newContext({ viewport: { width, height: 800 }, javaScriptEnabled: awake, serviceWorkers: "block", locale: "en-US" });
  const page = await context.newPage();
  await page.goto(address);
  const here = () =>
    page.evaluate(() => {
      const head = document.querySelector("h1") as HTMLElement;
      let deep = head;
      while (deep.children.length === 1) deep = deep.children[0] as HTMLElement;
      const words = document.createRange();
      words.selectNodeContents(head);
      const rows: number[] = [];
      for (const { top, width, height } of words.getClientRects()) if (width > 1 && !rows.some((row) => Math.abs(row - top) < height / 2)) rows.push(top);
      const root = document.documentElement;
      return {
        ready: document.readyState === "complete" && [...document.fonts].every((face) => face.status !== "loading"),
        size: Number.parseFloat(getComputedStyle(deep).fontSize),
        rows: rows.length,
        bar: window.innerWidth - root.clientWidth,
        wide: root.scrollWidth - root.clientWidth,
      };
    });
  // Until the size of the headline has stayed the same for a while.
  let last = await here();
  for (let same = 0, turn = 0; same < 4 && turn < 60; turn++) {
    await page.waitForTimeout(120);
    const now = await here();
    same = now.ready && now.size === last.size && now.rows === last.rows ? same + 1 : 0;
    last = now;
  }
  await context.close();
  return last;
}

for (const width of [390, 820, 1024, 1280, 1440, 1720])
  test(`the first look at ${width} pixels is the one that stays`, async ({ browser, baseURL }) => {
    const address = `${baseURL}/`;
    const [before, after] = [await look(browser, address, width, false), await look(browser, address, width, true)];
    expect(before.bar, "this Chrome shows its scrollbar").toBeGreaterThan(9);
    expect(before.wide, "nothing stands out of the window").toBeLessThanOrEqual(1);
    expect(after.wide, "nor later").toBeLessThanOrEqual(1);
    expect(before.rows, "the headline has as many lines as later").toBe(after.rows);
    expect(Math.abs(before.size - after.size), `${before.size} pixels, later ${after.size}`).toBeLessThan(1.5);
  });
