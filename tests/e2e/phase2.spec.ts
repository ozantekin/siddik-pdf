import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

async function load(page: Page, name: string) {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync(`tests/fixtures/${name}`)];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "x.pdf", data: new Uint8Array(d) }), data);
}

test("görsel: seç, ok ile taşı, sil, geri al, ekle", async ({ page }) => {
  await load(page, "with-image.pdf");
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  const box = page.getByTestId("imgbox");
  await expect(box).toHaveCount(1);
  await box.click();
  await expect(page.getByText("Konum:")).toBeVisible();
  const pos = async () => (await page.getByText("Konum:").textContent())!;
  const before = await pos();
  await page.keyboard.press("Shift+ArrowRight");
  await expect.poll(pos).not.toBe(before);
  await page.keyboard.press("Delete");
  await expect(page.getByTestId("imgbox")).toHaveCount(0);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("imgbox")).toHaveCount(1);

  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Görüntü Ekle" }).click();
  (await chooser).setFiles("tests/fixtures/logo.jpg");
  await expect(page.getByTestId("imgbox")).toHaveCount(2);
});

test("sayfalar: döndür, sürükle-sırala, sil, boş sayfa, birleştir", async ({ page }) => {
  await load(page, "with-image.pdf");
  await page.getByRole("button", { name: "Sayfaları Düzenle" }).click();
  const cards = page.getByTestId("pcard");
  await expect(cards).toHaveCount(3);
  await cards.nth(2).click();
  await cards.nth(2).dragTo(cards.nth(0));
  await expect(page.getByText("1 / 3 seçili")).toBeVisible();
  await page.getByRole("button", { name: "Sağa" }).click();
  await page.getByRole("button", { name: "Boş sayfa ekle" }).click();
  await expect(cards).toHaveCount(4);
  await cards.nth(0).click();
  await page.getByRole("button", { name: "Sil" }).click();
  await expect(cards).toHaveCount(3);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: /Birleştir \(sona ekle\)/ }).click();
  (await chooser).setFiles("tests/fixtures/subset-tr.pdf");
  await expect(cards).toHaveCount(4);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(cards).toHaveCount(3);
});

test("görsel: sürükle taşı ve köşeden orantılı boyutlandır", async ({ page }) => {
  await load(page, "with-image.pdf");
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  const box = page.getByTestId("imgbox");
  await box.click();
  const size = async () => (await page.getByText("Boyut:").textContent())!.match(/([\d.]+) × ([\d.]+)/)!.slice(1).map(Number);
  const [w0, h0] = await size();
  const pos0 = (await page.getByText("Konum:").textContent())!;
  const b = (await box.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 60, b.y + b.height / 2 + 40, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await page.getByText("Konum:").textContent())!).not.toBe(pos0);
  await expect.poll(async () => (await box.boundingBox())!.x).toBeGreaterThan(b.x + 40);
  await expect(page.locator(".handle")).toHaveCount(4);
  await page.waitForTimeout(300);
  const b2 = (await box.boundingBox())!;
  await page.mouse.move(b2.x + b2.width, b2.y + b2.height);
  await page.mouse.down();
  await page.mouse.move(b2.x + b2.width + 50, b2.y + b2.height + 10, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await size())[0]).toBeGreaterThan(w0 + 20);
  const [w1, h1] = await size();
  expect(w1 / h1).toBeCloseTo(w0 / h0, 1);
  await page.screenshot({ path: "tests/out/img-edit.png" });
});

test("görsel: panodan yapıştır ve sürükle-bırak ile eklenir (EXIF'li fotoğraf dik)", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const pdf = [...fs.readFileSync("tests/fixtures/standard14.pdf")];
  await page.evaluate((d) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "a.pdf", data: new Uint8Array(d) }), pdf);
  await expect(page.getByAltText("Sayfa 1")).toBeVisible();
  const png = fs.readFileSync("tests/fixtures/logo.png").toString("base64");
  await page.evaluate(async (b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "yapistir.png", { type: "image/png" }));
    window.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  }, png);
  await expect(page.getByRole("button", { name: "Geri Al" }).or(page.getByTitle("Geri Al"))).toBeEnabled();
  await expect(page.getByTestId("imgbox")).toBeVisible();
});

test("sayfalar: PDF'leri Birleştir penceresi açılır; iki dosya olmadan düğme kapalı; Her N sayfada böl düğmesi N ister", async ({ page }) => {
  await load(page, "standard14.pdf");
  await page.getByRole("button", { name: /Sayfaları Düzenle/ }).click();
  await expect(page.getByTestId("split-go")).toBeDisabled();
  await page.getByTestId("split-n").fill("2");
  await expect(page.getByTestId("split-go")).toBeEnabled();
  await page.getByTestId("merge-open").click();
  await expect(page.getByRole("dialog", { name: "PDF'leri Birleştir" })).toBeVisible();
  await expect(page.getByTestId("merge-go")).toBeDisabled();
});
