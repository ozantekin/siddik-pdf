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
