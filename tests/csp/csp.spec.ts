import { expect, test } from "@playwright/test";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "../../src/pdf-engine/engine";

const conf = JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json", "utf8"));
const CSP: string = conf.app.security.csp;

test("CSP (uygulamadaki gerçek ilke): ihlal yok, dışarıya tek istek yok", async ({ page }) => {
  // 1) İlke kendi içinde dar: connect-src içinde hiçbir dış ana makine yok
  const connect = CSP.split(";").map((s) => s.trim()).find((s) => s.startsWith("connect-src"))!;
  expect(connect).not.toMatch(/https?:\/\/(?!ipc\.localhost)/);
  expect(CSP).not.toMatch(/'unsafe-eval'/);
  expect(CSP).not.toMatch(/script-src[^;]*'unsafe-inline'/);

  // 2) Gerçek ilkeyle çalıştır
  await page.route("**/*", async (route) => {
    const res = await route.fetch();
    const headers = { ...res.headers() };
    if (route.request().resourceType() === "document") headers["content-security-policy"] = CSP;
    await route.fulfill({ response: res, headers });
  });
  const requested: string[] = [];
  page.on("request", (r) => requested.push(r.url()));
  await page.addInitScript(() => {
    (window as never as { __v: string[] }).__v = [];
    document.addEventListener("securitypolicyviolation", (e) => (window as never as { __v: string[] }).__v.push(`${e.violatedDirective} ${e.blockedURI}`));
  });
  page.on("dialog", (d) => void d.accept());
  const pageErrors: string[] = [];
  page.on("pageerror", (e) => pageErrors.push(e.message));

  await page.goto("/");
  // dosya aç (üretim derlemesinde test kancası yok: gerçek "Aç" akışı)
  const png = mupdf.Document.openDocument(fs.readFileSync("tests/fixtures/subset-tr.pdf"), "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.scale(3, 3), mupdf.ColorSpace.DeviceRGB, false, true).asPNG().slice();
  const e = new PdfEngine(async (f) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`)));
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
  e.insertBlankPage(1, 595.28, 841.89);
  await e.addImage(1, png, 0, 0, 595.28);
  e.deletePages([0]);
  fs.mkdirSync("tests/out", { recursive: true });
  fs.writeFileSync("tests/out/csp-tarama.pdf", e.save());
  const chooser = page.waitForEvent("filechooser");
  await page.getByTitle("Aç…").click();
  (await chooser).setFiles("tests/out/csp-tarama.pdf");
  await page.getByAltText("Sayfa 1").waitFor({ timeout: 30000 }).catch(async () => {
    throw new Error("sayfa açılmadı; ihlaller: " + JSON.stringify(await page.evaluate(() => (window as never as { __v: string[] }).__v)) + " hatalar: " + pageErrors.join(" | ") + " istekler: " + requested.slice(-8).join(" "));
  });

  // OCR (Worker + WASM + blob): CSP'ye en duyarlı özellik
  await page.getByTestId("ocrbtn").click();
  await page.getByTestId("ocr-start").click();
  await expect(page.getByText(/OCR tamamlandı/)).toBeVisible({ timeout: 250000 });
  // Hakkında + lisans metni (aynı kaynaktan fetch)
  await page.getByRole("button", { name: "Yardım" }).click();
  await page.getByRole("button", { name: /Hakkında/ }).click();
  await page.getByTestId("about-licenses").click();
  await expect(page.getByTestId("notices")).toContainText("mupdf");

  expect(await page.evaluate(() => (window as never as { __v: string[] }).__v)).toEqual([]);
  expect(pageErrors).toEqual([]);
  const external = requested.filter((u) => { const x = new URL(u); return !["localhost", "127.0.0.1"].includes(x.hostname) && !["blob:", "data:"].includes(x.protocol); });
  expect(external).toEqual([]);
});
