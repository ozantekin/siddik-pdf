import { expect, test } from "@playwright/test";
import fs from "node:fs";
import * as mupdf from "mupdf";

test("parolalı PDF: yanlış parola uyarı verir, doğrusu açar; parola koy/kaldır", async ({ page }) => {
  const pw = "Çağrı Şükrü 1";
  const enc = [...mupdf.Document.openDocument(fs.readFileSync("tests/fixtures/subset-tr.pdf"), "application/pdf").saveToBuffer(`encrypt=aes-256,user-password=${pw},owner-password=${pw}`).asUint8Array().slice()];
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  await page.evaluate((d) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "gizli.pdf", data: new Uint8Array(d) }), enc);
  await expect(page.getByTestId("open-pw")).toBeVisible();
  await page.getByTestId("open-pw").fill("yanlis");
  await page.getByTestId("open-pw-ok").click();
  await expect(page.getByRole("alert")).toContainText("yanlış");
  await page.getByTestId("open-pw").fill(pw);
  await page.getByTestId("open-pw-ok").click();
  await expect(page.getByTestId("open-pw")).toHaveCount(0);
  await expect(page.locator(".page").first()).toBeVisible();
  await expect(page.getByTestId("protectbtn")).toContainText("✓");
  await page.getByTestId("protectbtn").click();
  await expect(page.getByTestId("pw-remove")).toBeVisible();
  await page.getByTestId("pw-remove").click();
  await expect(page.getByTestId("protectbtn")).not.toContainText("✓");
  await page.getByTestId("protectbtn").click();
  await page.getByTestId("pw-new").fill("abc123");
  await page.getByTestId("pw-again").fill("farkli");
  await page.getByTestId("pw-apply").click();
  await expect(page.getByRole("alert")).toContainText("aynı değil");
  await page.getByTestId("pw-again").fill("abc123");
  await page.getByTestId("pw-apply").click();
  await expect(page.getByTestId("protectbtn")).toContainText("✓");
});

async function loadBytes(page: import("@playwright/test").Page, bytes: number[], name = "k.pdf") {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  await page.evaluate((d) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "k.pdf", data: new Uint8Array(d) }), bytes);
  void name;
}

test("izin kısıtı: sahip parolası ve izinler ayarlanır, doğrulamalar çalışır", async ({ page }) => {
  await loadBytes(page, [...fs.readFileSync("tests/fixtures/standard14.pdf")]);
  await page.getByTestId("protectbtn").click();
  await page.getByTestId("pw-use-user").uncheck();
  await page.getByTestId("pw-apply").click();
  await expect(page.getByRole("alert")).toContainText("açma parolası belirleyin");
  await page.getByTestId("pw-restrict").check();
  await page.getByTestId("perm-edit").uncheck();
  await page.getByTestId("pw-owner").fill("sahip1");
  await page.getByTestId("pw-owner2").fill("baska");
  await page.getByTestId("pw-apply").click();
  await expect(page.getByRole("alert")).toContainText("aynı değil");
  await page.getByTestId("pw-owner2").fill("sahip1");
  await page.getByTestId("pw-apply").click();
  await expect(page.getByTestId("protectbtn")).toContainText("✓");
});

test("izin kısıtlı belgede koruma sahip parolası olmadan kaldırılamaz; sahip parolasıyla açılınca kaldırılır", async ({ page }) => {
  const restricted = [...mupdf.Document.openDocument(fs.readFileSync("tests/fixtures/standard14.pdf"), "application/pdf").saveToBuffer("encrypt=aes-256,user-password=,owner-password=sahip1,permissions=-3904").asUint8Array().slice()];
  await loadBytes(page, restricted);
  await page.getByTestId("protectbtn").click();
  await expect(page.getByTestId("pw-locked")).toBeVisible();
  await expect(page.getByTestId("pw-remove")).toHaveCount(0);
  await expect(page.getByTestId("pw-apply")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.mouse.click(5, 5);
  // sahip parolasıyla açıldığında değiştirilebilir (sahip parolası açma parolası olarak da denenir)
  const both = [...mupdf.Document.openDocument(fs.readFileSync("tests/fixtures/standard14.pdf"), "application/pdf").saveToBuffer("encrypt=aes-256,user-password=sahip1,owner-password=sahip1,permissions=-3904").asUint8Array().slice()];
  await loadBytes(page, both);
  await page.getByTestId("open-pw").fill("sahip1");
  await page.getByTestId("open-pw-ok").click();
  await page.getByTestId("protectbtn").click();
  await expect(page.getByTestId("pw-remove")).toBeVisible();
  await page.getByTestId("pw-remove").click();
  await expect(page.getByTestId("protectbtn")).not.toContainText("✓");
});
