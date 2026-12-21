import { expect, test } from "@playwright/test";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "../../src/pdf-engine/engine";

async function bigDoc(): Promise<number[]> {
  const w = 2000, h = 1400;
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  const px = pix.getPixels();
  let seed = 7;
  for (let i = 0; i < w * h; i++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; px[i * 3] = 120 + ((seed >>> 8) & 63); px[i * 3 + 1] = 90 + ((seed >>> 12) & 63); px[i * 3 + 2] = 200 + ((seed >>> 16) & 31); }
  const e = new PdfEngine(async (f) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`)));
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
  await e.addImage(0, pix.asPNG().slice(), 50, 250, 400);
  return [...e.save()];
}

test("sıkıştır: tahmin gösterir, uygular, geri alınır; görselsiz belgede uyarır", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const load = (name: string, d: number[]) => page.evaluate(([n, a]) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: n as string, data: new Uint8Array(a as number[]) }), [name, d]);
  await load("buyuk.pdf", await bigDoc());
  await page.getByTestId("compressbtn").click();
  await expect(page.getByTestId("est")).toContainText("küçülme", { timeout: 30000 });
  await page.getByTestId("lvl-strong").click();
  await expect(page.getByTestId("est")).toContainText("küçülme", { timeout: 30000 });
  await page.getByTestId("compress-apply").click();
  await expect(page.getByText(/Sıkıştırıldı:/)).toBeVisible({ timeout: 30000 });
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTitle("Yinele")).toBeEnabled(); // geri alma bitmeden yeni belge yüklenmesin
  await load("duz.pdf", [...fs.readFileSync("tests/fixtures/subset-tr.pdf")]);
  await page.getByTestId("compressbtn").click();
  await expect(page.getByTestId("est")).toContainText("küçültülebilecek görsel yok", { timeout: 30000 });
  await expect(page.getByTestId("compress-apply")).toBeDisabled();
});

test("sıkıştır: kazanç %5'ten azsa uyarı gösterir ve onay ister", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  // Metni ağır, tek küçük görselli belge: görsel küçülse bile toplam kazanç %5'in altında
  const e = new PdfEngine(async (f) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`)));
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/big-300.pdf")));
  // Zaten düşük kaliteli büyük JPEG (yeniden sıkıştırılınca kazanç yok) + küçülebilen küçük bir görsel
  const w = 1300, h = 900;
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  const px = pix.getPixels();
  let seed = 5;
  for (let i = 0; i < w * h * 3; i++) { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; px[i] = (seed >>> 8) & 255; }
  await e.addImage(0, pix.asJPEG(30, false).slice(), 30, 30, 560);
  await e.addImage(0, new Uint8Array(fs.readFileSync("tests/fixtures/logo.png")), 350, 600, 100);
  const d = [...e.save()];
  await page.evaluate((a) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "k.pdf", data: new Uint8Array(a) }), d);
  await page.getByTestId("compressbtn").click();
  await expect(page.getByTestId("small-gain")).toBeVisible({ timeout: 30000 });
  await expect(page.getByTestId("compress-apply")).toBeDisabled();
  await page.getByTestId("gain-ok").check();
  await expect(page.getByTestId("compress-apply")).toBeEnabled();
});
