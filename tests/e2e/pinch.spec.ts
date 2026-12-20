import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("kıstırma (ctrl+tekerlek) yakınlaştırır, sayfa yakınlaştırması engellenir", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync("tests/fixtures/subset-tr.pdf")];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "subset-tr.pdf", data: new Uint8Array(d) }), data);
  const zoom = page.locator("span.zoom");
  await expect(zoom).toBeVisible();
  const before = parseInt((await zoom.textContent())!);
  const prevented = await page.evaluate(() => {
    const v = document.getElementById("viewer")!;
    const r = v.getBoundingClientRect();
    const e = new WheelEvent("wheel", { deltaY: -40, ctrlKey: true, clientX: r.left + 100, clientY: r.top + 100, bubbles: true, cancelable: true });
    v.dispatchEvent(e);
    return e.defaultPrevented;
  });
  expect(prevented).toBe(true);
  await expect.poll(async () => parseInt((await zoom.textContent())!)).toBeGreaterThan(before);
});
