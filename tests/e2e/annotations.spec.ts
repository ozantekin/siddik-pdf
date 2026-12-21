import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

async function load(page: Page, name: string) {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync(`tests/fixtures/${name}`)];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "x.pdf", data: new Uint8Array(d) }), data);
}

test("şekil çiz, metin kutusu ekle, yorumlar panelinde listele, taşı, sil, geri al, kalıcı yap", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await load(page, "standard14.pdf");
  await page.getByRole("button", { name: "İşaretle" }).click();
  // ilk kullanımda yazar adı sorulur
  await page.getByTestId("author-input").fill("Sıddık Abi");
  await page.getByRole("button", { name: "Tamam" }).click();
  const layer = page.getByTestId("mlayer");
  const b = (await layer.boundingBox())!;
  const drag = async (x0: number, y0: number, x1: number, y1: number) => {
    await page.mouse.move(b.x + x0, b.y + y0);
    await page.mouse.down();
    await page.mouse.move(b.x + x1, b.y + y1, { steps: 6 });
    await page.mouse.up();
  };

  await page.getByTestId("at-Square").click();
  await page.getByTestId("mc-Kırmızı").click();
  await drag(b.width * 0.2, 330, b.width * 0.5, 400);
  await expect(page.locator("[data-testid=mark][data-type=Square]")).toHaveCount(1);

  await page.getByTestId("at-Arrow").click();
  await drag(b.width * 0.2, 440, b.width * 0.6, 480);
  await expect(page.locator("[data-testid=mark][data-type=Line]")).toHaveCount(1);

  await page.getByTestId("at-FreeText").click();
  await drag(b.width * 0.2, 520, b.width * 0.6, 570);
  await page.getByTestId("ft-input").fill("Şişli çağrı İĞ");
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page.locator("[data-testid=mark][data-type=FreeText]")).toHaveCount(1);

  // yorumlar paneli
  await page.getByTestId("tab-comments").click();
  await expect(page.getByTestId("cm-item")).toHaveCount(3);
  await expect(page.getByTestId("cm-list")).toContainText("Sıddık Abi");
  await expect(page.getByTestId("cm-list")).toContainText("Şişli çağrı İĞ");
  await page.getByTestId("cm-filter").selectOption("FreeText");
  await expect(page.getByTestId("cm-item")).toHaveCount(1);
  await page.getByTestId("cm-filter").selectOption("");

  // seçip taşı
  await page.getByTestId("tab-tools").click();
  await page.getByTestId("at-select").click();
  const sq = page.locator("[data-testid=mark][data-type=Square]");
  const r0 = (await sq.boundingBox())!;
  await page.mouse.move(r0.x + r0.width / 2, r0.y + r0.height / 2);
  await page.mouse.down();
  await page.mouse.move(r0.x + r0.width / 2 + 60, r0.y + r0.height / 2 - 30, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => Math.round(((await sq.boundingBox())!).x - r0.x)).toBeGreaterThan(40);

  // renk değiştir (seçili) ve sil
  await page.getByTestId("mc-Mavi").click();
  await page.getByTestId("del-markup").click();
  await expect(sq).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(sq).toHaveCount(1);

  // kalıcı hale getir: işaretlemeler kaybolur (artık sayfanın parçası)
  await page.getByTestId("tab-comments").click();
  await page.getByTestId("flatten").click();
  await expect(page.getByTestId("mark")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("mark")).toHaveCount(3);
});
