import { expect, test } from "@playwright/test";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "../../src/pdf-engine/engine";

/** Metin içermeyen, yalnızca sayfa resminden oluşan "taranmış" PDF. */
async function scannedDoc(): Promise<number[]> {
  const png = mupdf.Document.openDocument(fs.readFileSync("tests/fixtures/subset-tr.pdf"), "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.scale(3, 3), mupdf.ColorSpace.DeviceRGB, false, true).asPNG().slice();
  const e = new PdfEngine(async (f) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`)));
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
  e.insertBlankPage(1, 595.28, 841.89);
  await e.addImage(1, png, 0, 0, 595.28);
  e.deletePages([0]);
  return [...e.save()];
}

test("OCR: taranmış sayfayı tanır, arama çalışır, geri alınır", async ({ page }) => {
  test.setTimeout(240000);
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const d = await scannedDoc();
  await page.evaluate((a) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "tarama.pdf", data: new Uint8Array(a) }), d);
  await page.getByTestId("ocrbtn").click();
  await expect(page.getByText("1 sayfa (taranmış görünüyor)")).toBeVisible();
  await page.getByTestId("ocr-start").click();
  await expect(page.getByTestId("ocr-progress")).toBeVisible();
  await expect(page.getByText(/OCR tamamlandı/)).toBeVisible({ timeout: 200000 });
  // arama: OCR öncesi sonuç yoktu
  await page.getByTitle("Bul").or(page.getByTitle("Ara")).first().click();
  await page.getByPlaceholder("Belgede ara").fill("ödeme");
  await page.keyboard.press("Enter");
  await expect(page.getByText(/1\/1 sayfa · \d+ eşleşme/)).toBeVisible({ timeout: 10000 });
  await page.keyboard.press("Escape");
  await page.keyboard.press("ControlOrMeta+z");
  await page.getByTestId("ocrbtn").click();
  await expect(page.getByText("1 sayfa (taranmış görünüyor)")).toBeVisible();
});
