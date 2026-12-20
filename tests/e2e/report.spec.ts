import { expect, test } from "@playwright/test";

test("Yardım → Sorun Bildir penceresi açılır; tarayıcı modunda paket uyarısı verir", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Yardım" }).click();
  await page.getByRole("button", { name: /Sorun Bildir/ }).click();
  const dlg = page.getByRole("dialog", { name: "Sorun Bildir" });
  await expect(dlg).toBeVisible();
  await expect(page.getByTestId("report-pdf")).toBeDisabled(); // belge yokken PDF eklenemez
  await page.getByTestId("report-what").fill("deneme");
  await page.getByTestId("report-make").click();
  await expect(dlg).toContainText("masaüstü uygulamasında");
});
