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

async function loadDoc(page: import("@playwright/test").Page, name = "standard14.pdf") {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync(`tests/fixtures/${name}`)];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "rapor.pdf", data: new Uint8Array(d) }), data);
}

test("üst/alt bilgi değişkenli eklenir, kaldır düğmesi görünür, ayarlar hatırlanır", async ({ page }) => {
  await loadDoc(page);
  await page.getByTestId("stampbtn").click();
  await page.getByTestId("tab-hf").click();
  await page.getByTestId("hdr-0").fill("{dosyaadı}");
  await page.getByTestId("hdr-2").fill("{tarih}");
  await page.getByTestId("ftr-1").fill("Sayfa {sayfa} / {toplam} ŞİŞLİ");
  await page.getByTestId("stamp-apply").click();
  // arama ile sayfaya yazıldığını doğrula
  await page.keyboard.press("ControlOrMeta+f");
  await page.locator(".searchbar input").fill("rapor");
  await page.keyboard.press("Enter");
  await expect(page.locator(".searchbar")).toContainText("1");
  await page.keyboard.press("Escape");
  // yeniden aç: kaldır bölümü ve hatırlanan alanlar
  await page.getByTestId("stampbtn").click();
  await expect(page.getByTestId("stamp-remove")).toContainText("1 sayfada üst/alt bilgi");
  await page.getByTestId("tab-hf").click();
  await expect(page.getByTestId("ftr-1")).toHaveValue("Sayfa {sayfa} / {toplam} ŞİŞLİ");
  await page.getByTestId("rm-hf").click();
  await page.getByTestId("stampbtn").click();
  await expect(page.getByTestId("stamp-remove")).toHaveCount(0);
});

test("görsel filigran arkaya eklenir ve kaldırılır", async ({ page }) => {
  await loadDoc(page);
  await page.getByTestId("stampbtn").click();
  await page.getByTestId("wm-kind-image").check();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByTestId("wm-pick").click()]);
  await chooser.setFiles("tests/fixtures/logo.png");
  await expect(page.getByTestId("wm-pick")).toContainText("logo.png");
  await page.getByTestId("wm-layer").selectOption("back");
  await page.getByTestId("stamp-apply").click();
  await page.getByTestId("stampbtn").click();
  await expect(page.getByTestId("stamp-remove")).toContainText("1 sayfada filigran");
  await page.getByTestId("rm-wm").click();
  await page.getByTestId("stampbtn").click();
  await expect(page.getByTestId("stamp-remove")).toHaveCount(0);
});
