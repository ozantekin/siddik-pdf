import { expect, test } from "@playwright/test";
import fs from "node:fs";
import { PdfEngine } from "../../src/pdf-engine/engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));

test("aç → düzenle → geri al → yinele → kaydet → yeniden aç", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync("tests/fixtures/subset-tr.pdf")];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "subset-tr.pdf", data: new Uint8Array(d) }), data);
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  await page.locator(".block").nth(1).dblclick();
  const ed = page.locator("textarea.editor");
  await ed.fill("Düzenlendi: çğıİöşü ÇĞIİÖŞÜ");
  await ed.press("ControlOrMeta+Enter");
  await expect(page.locator(".title")).toContainText("•");

  await page.keyboard.press("ControlOrMeta+z");
  await page.waitForTimeout(1500);
  await expect(page.getByTitle("Yinele")).toBeEnabled();
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(page.getByTitle("Geri Al")).toBeEnabled();

  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  const path = await (await dl).path();
  const re = new PdfEngine(loader);
  re.open(new Uint8Array(fs.readFileSync(path)));
  const txt = re.pageText(0);
  expect(txt).toContain("Düzenlendi: çğıİöşü ÇĞIİÖŞÜ");
  expect(txt).not.toContain("Ödeme günü");
  expect(re.search("ĞIİÖŞÜ").length).toBe(1); // aranabilir
});

test("arayüzden düzenleme: Türkçe harfler kutucuğa dönüşmez (çizilmiş sayfa özgün ile aynı görünür)", async ({ page }) => {
  const mupdf = await import("mupdf");
  const src = new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf"));
  const e0 = new PdfEngine(loader);
  e0.open(src);
  const blk = e0.getTextBlocks(0).find((b) => b.lines.some((l) => l.text.includes("Müdürlüğe")))!;
  const box = blk.lines[0].bbox;
  const region = (b: Uint8Array) => {
    const pm = mupdf.Document.openDocument(b, "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.scale(3, 3), mupdf.ColorSpace.DeviceGray, false, true);
    const W = pm.getWidth(), px = pm.getPixels(), out: number[] = [];
    for (let y = Math.floor(box[1] * 3); y < Math.floor(box[3] * 3); y++) for (let x = Math.floor(box[0] * 3); x < Math.floor((box[0] + 180) * 3); x++) out.push(px[y * W + x]);
    return out;
  };
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "subset-tr.pdf", data: new Uint8Array(d) }), [...src]);
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  await page.locator(".block").nth(1).dblclick();
  const ed = page.locator("textarea.editor");
  await ed.fill((await ed.inputValue()) + " ı");
  await ed.press("ControlOrMeta+Enter");
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Kaydet" }).first().click();
  const out = new Uint8Array(fs.readFileSync(await (await dl).path()));
  const a = region(src), b = region(out);
  let d = 0;
  for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]);
  expect(d / a.length).toBeLessThan(12);
});
