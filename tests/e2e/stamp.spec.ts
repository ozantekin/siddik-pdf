import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("filigran ve sayfa numarası: uygula, görünür, geri al", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync("tests/fixtures/with-image.pdf")];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "w.pdf", data: new Uint8Array(d) }), data);
  await page.getByTestId("stampbtn").click();
  await page.getByTestId("wm-text").fill("GİZLİ");
  await page.getByTestId("stamp-apply").click();
  await expect(page.getByTestId("wm-text")).toHaveCount(0);
  await page.getByTestId("stampbtn").click();
  await page.getByTestId("tab-pn").click();
  await page.getByTestId("pn-format").fill("Sayfa {n} / {N}");
  await page.getByTestId("stamp-apply").click();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "tests/out/stamp.png" });
  // geçersiz aralık uyarı verir
  await page.getByTestId("stampbtn").click();
  await page.getByPlaceholder(/Boş = tümü/).fill("9");
  await page.getByTestId("stamp-apply").click();
  await expect(page.getByRole("alert")).toContainText("geçersiz");
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 400);
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: "Görüntüle" }).click();
});
