import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

async function load(page: Page, name: string) {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync(`tests/fixtures/${name}`)];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "x.pdf", data: new Uint8Array(d) }), data);
}

test("vurgula: metin üzerinde sürükle, renk seç, seç ve sil, geri al", async ({ page }) => {
  await load(page, "subset-tr.pdf");
  await page.getByRole("button", { name: "İşaretle" }).click();
  await page.getByTestId("mc-Yeşil").click();
  const layer = page.getByTestId("mlayer");
  await expect(layer).toBeVisible();
  const lb = (await layer.boundingBox())!;
  // sayfa üstündeki "Ödeme günü..." satırı (zoom'a göre): üst bölgede
  const z = lb.width / 595.27;
  const y = (146 - 4) * z + lb.y;
  await page.mouse.move(lb.x + 75 * z, y);
  await page.mouse.down();
  await page.mouse.move(lb.x + 300 * z, y, { steps: 6 });
  await page.mouse.up();
  await expect(page.getByTestId("mark").first()).toBeVisible();
  await page.waitForTimeout(800);
  await page.screenshot({ path: "tests/out/markup.png" });
  await page.getByTestId("mark").first().click();
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("mark")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("mark").first()).toBeVisible();
});

test("imza: çiz, kaydet, yerleştir, seçili görsel olarak taşınabilir", async ({ page }) => {
  await load(page, "standard14.pdf");
  await page.getByTestId("signbtn").click();
  await page.getByTestId("signew").click();
  const pad = page.getByTestId("sigpad");
  const b = (await pad.boundingBox())!;
  await page.mouse.move(b.x + 40, b.y + 150);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(b.x + 40 + i * 30, b.y + 150 + (i % 2 ? -60 : 40), { steps: 2 });
  await page.mouse.up();
  await page.getByTestId("sigsave").click();
  await expect(page.getByTestId("sigitem")).toHaveCount(1);
  await page.getByTestId("sigitem").click();
  const pg = page.locator(".page").first();
  const pb = (await pg.boundingBox())!;
  await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await expect(page.getByTestId("imgbox")).toHaveCount(1);
  await expect(page.getByText("Boyut:")).toBeVisible();
  await page.screenshot({ path: "tests/out/signature.png" });
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("imgbox")).toHaveCount(0);
});
