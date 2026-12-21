import { expect, test } from "@playwright/test";
import fs from "node:fs";

test("form: Türkçe yaz, işaretle, seç, geri al", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync("tests/fixtures/form.pdf")];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "f.pdf", data: new Uint8Array(d) }), data);
  await page.getByRole("button", { name: "Formu Doldur" }).click();
  const ad = page.getByTestId("f-adsoyad");
  await ad.fill("Çağrı Şükrü İğdır");
  await ad.blur();
  await page.getByTestId("f-onay").click();
  await page.getByTestId("f-sehir").selectOption("Ankara");
  await page.waitForTimeout(700);
  await expect(page.getByTestId("f-adsoyad")).toHaveValue("Çağrı Şükrü İğdır");
  await expect(page.getByTestId("f-onay")).toBeChecked();
  await expect(page.getByTestId("f-sehir")).toHaveValue("Ankara");
  await page.screenshot({ path: "tests/out/form.png" });
  await page.getByRole("button", { name: "Görüntüle" }).click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "tests/out/form-view.png" });
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await page.keyboard.press("ControlOrMeta+z");
  await page.getByRole("button", { name: "Formu Doldur" }).click();
  await expect(page.getByTestId("f-onay")).not.toBeChecked();
  await expect(page.getByTestId("f-adsoyad")).toHaveValue("");
});

async function loadForm(page: import("@playwright/test").Page, name: string) {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  const data = [...fs.readFileSync(`tests/fixtures/${name}`)];
  await page.evaluate((d) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "f.pdf", data: new Uint8Array(d) }), data);
  await page.getByRole("button", { name: "Formu Doldur" }).click();
}

test("form v2: alan sayısı, Tab sırası, temizle, düzleştir, geri al", async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await loadForm(page, "form.pdf");
  await expect(page.getByTestId("form-count")).toContainText("doldurulabilir alan");
  // Tab ile sırayla gezinme: ilk alandan sonra odak sonraki alana geçer
  const inputs = page.locator(".ffield");
  const n = await inputs.count();
  expect(n).toBeGreaterThan(2);
  await inputs.first().focus();
  await page.keyboard.press("Tab");
  await expect(inputs.nth(1)).toBeFocused();

  const ad = page.getByTestId("f-adsoyad");
  await ad.fill("Şükrü");
  await ad.blur();
  await page.waitForTimeout(500);
  await page.getByTestId("form-clear").click();
  await expect(page.getByTestId("f-adsoyad")).toHaveValue("");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("f-adsoyad")).toHaveValue("Şükrü");

  await page.getByTestId("form-flatten").click();
  await expect(page.locator(".ffield")).toHaveCount(0);
  await expect(page.getByTestId("form-none")).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".ffield").first()).toBeVisible();
});

test("form v2: alansız belgede ✓/✗ işareti konur ve geri alınır", async ({ page }) => {
  await loadForm(page, "standard14.pdf");
  await expect(page.getByTestId("form-none")).toBeVisible();
  await page.getByTestId("ft-check").click();
  const pb = (await page.locator(".page").first().boundingBox())!;
  await page.getByTestId("fmark-catch").click({ position: { x: 200, y: 300 } });
  await page.getByTestId("ft-cross").click();
  await page.getByTestId("fmark-catch").click({ position: { x: 260, y: 300 } });
  void pb;
  // Yorumlar: İşaretle modunda iki Ink görünür
  await page.getByRole("button", { name: "İşaretle" }).click();
  await page.getByTestId("tab-comments").click();
  await expect(page.getByTestId("cm-item")).toHaveCount(2);
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByTestId("cm-item")).toHaveCount(1);
});
