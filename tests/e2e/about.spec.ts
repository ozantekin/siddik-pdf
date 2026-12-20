import { expect, test } from "@playwright/test";

test("Yardım → Hakkında; lisanslar görünür; Ayarlar'da otomatik denetim kutusu kalıcı", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Yardım" }).click();
  await page.getByRole("button", { name: /Sıddık PDF Hakkında/ }).click();
  const dlg = page.getByRole("dialog", { name: "Hakkında" });
  await expect(dlg).toContainText("AGPL-3.0");
  await expect(dlg).toContainText("Güncellemeleri Denetle");
  await page.getByTestId("about-licenses").click();
  await expect(page.getByTestId("notices")).toContainText("mupdf", { timeout: 10000 });
  await page.getByTitle("Kapat").click();

  await page.getByRole("button", { name: "Dosya" }).click();
  await page.getByRole("button", { name: /Ayarlar/ }).click();
  const box = page.getByTestId("set-autoupdate");
  await expect(box).toBeChecked();
  await box.uncheck();
  await page.reload();
  await page.getByRole("button", { name: "Dosya" }).click();
  await page.getByRole("button", { name: /Ayarlar/ }).click();
  await expect(page.getByTestId("set-autoupdate")).not.toBeChecked();
});
