// Designs that people save in one design of the app and look for in the other. Runs with both behind the real web server.
import { expect, test } from "@playwright/test";
import { listen, open, stored } from "./both/steps";

test("designs saved in the classic design are there in the new one, and stay in both", async ({ page }) => {
  const faults = listen(page);
  const kept = async () => (await stored(page))["local qrstudio:designs:v1"];
  // The classic design
  const address = page.getByRole("textbox", { name: "Website URL" });
  const asks = page.getByRole("dialog");
  const saveThere = async (name: string, link: string) => {
    await open(page, "/", "classic");
    await address.fill(link);
    await page.getByRole("button", { name: "Save design" }).click();
    await asks.getByRole("textbox", { name: "Name" }).fill(name);
    await asks.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByRole("button", { name: `Open ${name}` })).toBeVisible();
  };
  // The new one
  const field = page.getByRole("textbox", { name: "Type a link" });
  const list = page.getByRole("dialog", { name: "Saved designs" });
  const names = list.getByRole("listitem").getByRole("heading");
  const showList = () => page.getByRole("button", { name: "Saved designs" }).click();

  await saveThere("Kitchen door", "example.com/soup");
  const first = await kept();
  expect(first).toContain("Kitchen door");

  await open(page, "/", "new");
  await showList();
  await expect(names).toHaveText(["Kitchen door"]);
  await list.getByRole("button", { name: "Open Kitchen door" }).click();
  await expect(field).toHaveValue("example.com/soup");
  await field.fill("example.com/bread");
  await showList();
  await list.getByRole("textbox", { name: "Name" }).fill("Bread bin");
  await list.getByRole("button", { name: "Save as new" }).click();
  await expect(names).toHaveText(["Bread bin", "Kitchen door"]);
  await page.reload();
  await showList();
  await expect(names).toHaveText(["Bread bin", "Kitchen door"]);
  // The classic design keeps its own list, letter by letter.
  expect(await kept()).toBe(first);

  // Later one more there, and the first one goes on: both arrive here, and nothing comes twice.
  await saveThere("Shop window", "example.com/shop");
  await page.getByRole("button", { name: "Open Kitchen door" }).click();
  await address.fill("example.com/stew");
  await page.getByRole("button", { name: "Save changes" }).click();
  await asks.getByRole("button", { name: "Update" }).click();
  await expect(asks).toBeHidden();
  await open(page, "/", "new");
  await showList();
  await expect(names).toHaveText(["Shop window", "Bread bin", "Kitchen door"]);
  await list.getByRole("button", { name: "Open Kitchen door" }).click();
  await expect(field).toHaveValue("example.com/stew");
  expect(faults).toEqual([]);
});
