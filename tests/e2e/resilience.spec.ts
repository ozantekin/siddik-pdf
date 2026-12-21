import { expect, test } from "@playwright/test";
import fs from "node:fs";

const load = async (page: import("@playwright/test").Page, name: string, data: number[]) => {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  await page.evaluate(([n, d]) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: n as string, data: new Uint8Array(d as number[]) }), [name, data]);
};

test("düzenlemeye izin vermeyen PDF: salt okunur şeridi, düzenleme araçları kapalı, kaydet kapalı", async ({ page }) => {
  await load(page, "kisitli.pdf", [...fs.readFileSync("tests/fixtures/restricted.pdf")]);
  await expect(page.getByTestId("infostrip")).toContainText("düzenlemeye izin vermiyor");
  await expect(page.getByRole("button", { name: /Metni Düzenle/ })).toBeDisabled();
  await expect(page.getByTestId("signbtn")).toBeDisabled();
  // Parola düğmesi açık: yalnızca kısıtların neden değiştirilemediğini söyler (izinler aşılmaz)
  await page.getByTestId("protectbtn").click();
  await expect(page.getByTestId("pw-locked")).toBeVisible();
  await expect(page.getByTestId("pw-remove")).toHaveCount(0);
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await expect(page.getByRole("button", { name: /Kaydet/ }).first()).toBeDisabled();
  await expect(page.getByAltText("Sayfa 1")).toBeVisible(); // yine de görüntülenebilir
});

test("bozuk xref'li PDF onarılarak açılır ve şeritte bildirilir", async ({ page }) => {
  const txt = fs.readFileSync("tests/fixtures/rich.pdf").toString("latin1").replace(/startxref\n\d+/, "startxref\n99999999");
  await load(page, "bozuk.pdf", [...Buffer.from(txt, "latin1")]);
  await expect(page.getByTestId("infostrip")).toContainText("onarılarak açıldı");
  await expect(page.getByAltText("Sayfa 1")).toBeVisible();
});

test("PDF olmayan dosya: anlaşılır mesaj, uygulama ayakta", async ({ page }) => {
  await load(page, "notlar.pdf", [...Buffer.from("Bu bir metin dosyasıdır. ".repeat(40))]);
  await expect(page.getByRole("alert")).toContainText("Bu dosya bir PDF değil.");
});
