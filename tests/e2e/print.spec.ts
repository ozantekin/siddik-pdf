import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

async function load(page: Page, file: string) {
  await page.addInitScript(() => { (window as unknown as { __printed: number }).__printed = 0; window.print = () => { (window as unknown as { __printed: number }).__printed++; }; });
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const d = [...fs.readFileSync(`tests/fixtures/${file}`)];
  await page.evaluate((x) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "a.pdf", data: new Uint8Array(x) }), d);
  await expect(page.getByAltText("Sayfa 1")).toBeVisible();
}

test("yazdır: Dosya menüsü → aralık → sayfalar 300 DPI hazırlanır, yazdırma çağrılır", async ({ page }) => {
  await load(page, "rich.pdf"); // 3 sayfa
  await page.getByRole("button", { name: "Dosya" }).click();
  await page.getByRole("button", { name: /Yazdır…/ }).click();
  await expect(page.getByRole("dialog", { name: "Yazdır" })).toBeVisible();
  await page.getByTestId("print-range").fill("9");
  await expect(page.getByRole("alert")).toContainText("Aralık geçersiz");
  await expect(page.getByTestId("print-go")).toBeDisabled();
  await page.getByTestId("print-range").fill("1-2");
  await page.getByTestId("print-go").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
  const imgs = await page.locator("#print-root img").evaluateAll((l) => l.map((i) => ({ w: (i as HTMLImageElement).naturalWidth, h: (i as HTMLImageElement).naturalHeight })));
  expect(imgs.length).toBe(2);
  expect(Math.abs(imgs[0].w - 2479)).toBeLessThan(10); // A4 @ 300 DPI ≈ 2479 px
  await expect(page.locator("#print-style")).toHaveCount(1);
});

test("Ctrl/⌘+P yazdırma penceresini açar (düzenleme yasağı yazdırmayı engellemez)", async ({ page }) => {
  await load(page, "restricted.pdf"); // yazdırma serbest, düzenleme yasak → yazdırabilir
  await page.keyboard.press("ControlOrMeta+p");
  await expect(page.getByTestId("print-go")).toBeEnabled();
});

test("yazdırma düzeni: tarayıcının yazdırma çıktısı (PDF) 3 sayfa, uygulama arayüzü içermez", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "page.pdf yalnızca Chromium'da");
  await load(page, "rich.pdf");
  await page.keyboard.press("ControlOrMeta+p");
  await page.getByTestId("print-go").click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __printed: number }).__printed)).toBe(1);
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const mupdf = await import("mupdf");
  const doc = mupdf.Document.openDocument(new Uint8Array(pdf), "application/pdf");
  expect(doc.countPages()).toBe(3);
  const b = doc.loadPage(0).getBounds();
  expect(Math.round(b[2] - b[0])).toBe(595);
  expect(Math.round(b[3] - b[1])).toBe(842);
  expect(doc.loadPage(0).toStructuredText().asText()).not.toContain("Metni Düzenle"); // arayüz yok
  expect(doc.loadPage(1).toStructuredText().asText().trim()).toBe(""); // sayfa görsel olarak basılır (metin katmanı yok)
});
