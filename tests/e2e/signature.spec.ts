import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";

async function load(page: Page, name: string) {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync(`tests/fixtures/${name}`)];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "x.pdf", data: new Uint8Array(d) }), data);
}

test("yazarak imza: yazı tipi seç, kaydet, tarihle yerleştir; e-İmza notu bir kez", async ({ page }) => {
  await load(page, "standard14.pdf");
  await page.getByTestId("signbtn").click();
  await expect(page.getByTestId("sig-notice")).toContainText("e-İmza");
  await page.getByRole("button", { name: "Anladım" }).click();
  await page.getByTestId("sigtype").click();
  await page.getByTestId("sigtype-name").fill("Şükrü Iğdır");
  await page.getByRole("button", { name: "Sacramento" }).click();
  await expect(page.getByTestId("sigtype-prev").locator("img")).toBeVisible();
  await page.getByTestId("sigsave").click();
  await expect(page.getByTestId("sigitem")).toHaveCount(1);
  await page.getByTestId("sig-date").check();
  await page.getByTestId("sigitem").click();
  const pb = (await page.locator(".page").first().boundingBox())!;
  await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
  await expect(page.getByTestId("imgbox")).toHaveCount(1);
  // tarih metin olarak sayfaya yazıldı: arama onu bulur
  const d = new Date();
  const txt = `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
  await page.keyboard.press("ControlOrMeta+f");
  await page.locator(".searchbar input").fill(txt);
  await page.keyboard.press("Enter");
  await expect(page.locator(".searchbar")).toContainText("1");
});

test("görselden imza: eşik ve eğiklik kaydırıcıları, önizleme, kaydet", async ({ page }) => {
  await load(page, "standard14.pdf");
  await page.getByTestId("signbtn").click();
  await page.getByTestId("sigscan").click();
  await page.getByTestId("sigscan-pick").waitFor();
  // Dosya seçici tarayıcıda gizli <input>; imza görselini doğrudan dosya olarak ver
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("sigscan-pick").click()]);
  await chooser.setFiles("tests/fixtures/sig.png");
  await expect(page.getByTestId("sigscan-prev").locator("img")).toBeVisible();
  await page.getByTestId("sig-thr").fill("200");
  await page.getByTestId("sig-skew").fill("3");
  await expect(page.getByTestId("sigscan-prev").locator("img")).toBeVisible();
  await page.getByTestId("sigsave").click();
  await expect(page.getByTestId("sigitem")).toHaveCount(1);
});

test("paraf: kaydet, tüm sayfalara at (ilk sayfa hariç), geri al", async ({ page }) => {
  await load(page, "big-300.pdf");
  await page.getByTestId("signbtn").click();
  await page.getByTestId("signew").click();
  const b = (await page.getByTestId("sigpad").boundingBox())!;
  await page.mouse.move(b.x + 60, b.y + 120);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(b.x + 60 + i * 25, b.y + 120 + (i % 2 ? -50 : 40), { steps: 2 });
  await page.mouse.up();
  await page.getByRole("radio").nth(1).check(); // Paraf
  await page.getByTestId("sigsave").click();
  await expect(page.getByTestId("sig-initials")).toBeVisible();
  await page.getByTestId("ini-all").click();
  await expect(page.getByText("Paraf 299 sayfaya eklendi.")).toBeVisible({ timeout: 20000 });
  await page.keyboard.press("ControlOrMeta+z");
});
