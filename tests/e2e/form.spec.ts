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
