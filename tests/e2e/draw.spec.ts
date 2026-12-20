import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("serbest çizim: çiz, renk/kalınlık, silgiyle sil, geri al", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync("tests/fixtures/standard14.pdf")];
  await page.evaluate((d) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "c.pdf", data: new Uint8Array(d) }), data);
  await page.getByRole("button", { name: "Çiz", exact: true }).click();
  await page.getByTestId("dc-Mavi").click();
  const layer = page.getByTestId("dlayer");
  const b = (await layer.boundingBox())!;
  const x0 = b.x + b.width * 0.3, y0 = b.y + b.height * 0.15;
  const stroke = async (y: number, wave: number) => {
    await page.mouse.move(x0, y);
    await page.mouse.down();
    for (let i = 1; i <= 15; i++) await page.mouse.move(x0 + i * 12, y + Math.sin(i / 2) * wave, { steps: 2 });
    await page.mouse.up();
  };
  await stroke(y0, 25);
  await expect(layer).toHaveAttribute("data-count", "1");
  await stroke(y0 + 90, 0);
  await expect(layer).toHaveAttribute("data-count", "2");
  await page.waitForTimeout(500);
  await page.screenshot({ path: "tests/out/draw.png" });
  // silgi: ikinci (düz) çizginin üstüne tıkla
  await page.getByTestId("tool-erase").click();
  await page.mouse.click(x0 + 90, y0 + 90);
  await expect(layer).toHaveAttribute("data-count", "1");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(layer).toHaveAttribute("data-count", "2");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(layer).toHaveAttribute("data-count", "1");
});
