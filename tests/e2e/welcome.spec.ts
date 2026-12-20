import { expect, test } from "@playwright/test";

test("karşılama ekranı: PDF Aç düğmesi ve son açılanlar; otomasyonda tur kendiliğinden açılmaz", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("recent", JSON.stringify(["/tmp/ornek-belge.pdf"])));
  await page.goto("/");
  await expect(page.getByTestId("welcome-open")).toBeVisible();
  await expect(page.getByTestId("welcome-recent")).toContainText("ornek-belge.pdf");
  await expect(page.getByTestId("tour")).toHaveCount(0);
});

test("tanıtım turu: 4 adım, Yardım → Tanıtımı Tekrar Göster ile açılır, Atla kapatır", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Yardım" }).click();
  await page.getByRole("button", { name: /Tanıtımı Tekrar Göster/ }).click();
  const tour = page.getByTestId("tour");
  await expect(tour).toContainText("1. PDF'i açın");
  for (const h of ["2. Yazıyı düzenleyin", "3. Kaydedin", "4. Takılırsanız"]) {
    await page.getByTestId("tour-next").click();
    await expect(tour).toContainText(h);
  }
  await page.getByTestId("tour-next").click(); // "Başla"
  await expect(tour).toHaveCount(0);
  await page.getByRole("button", { name: "Yardım" }).click();
  await page.getByRole("button", { name: /Tanıtımı Tekrar Göster/ }).click();
  await page.getByTestId("tour-skip").click();
  await expect(tour).toHaveCount(0);
});
