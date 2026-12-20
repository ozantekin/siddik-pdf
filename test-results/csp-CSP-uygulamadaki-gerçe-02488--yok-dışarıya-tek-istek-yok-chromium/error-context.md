# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: csp.spec.ts >> CSP (uygulamadaki gerçek ilke): ihlal yok, dışarıya tek istek yok
- Location: tests/csp/csp.spec.ts:9:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/OCR tamamlandı/)
Expected: visible
Timeout: 250000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByText(/OCR tamamlandı/) with timeout 250000ms
  - waiting for getByText(/OCR tamamlandı/)

```

```yaml
- dialog "OCR":
  - heading "Taranmış belgeyi aranabilir yap (OCR)" [level=3]
  - button "Kapat"
  - paragraph: Sayfa görüntüsünden Türkçe metni tanır ve sayfanın üstüne görünmez bir metin katmanı ekler. Sayfa aynı görünür; arama ve metin seçimi çalışır. Tamamen çevrimdışı çalışır.
  - radio "Yalnızca metni olmayan sayfalar 1 sayfa (taranmış görünüyor)" [checked]
  - text: Yalnızca metni olmayan sayfalar 1 sayfa (taranmış görünüyor)
  - radio "Tüm sayfalar (1) Zaten metni olan sayfalarda çift metin oluşabilir."
  - text: Tüm sayfalar (1) Zaten metni olan sayfalarda çift metin oluşabilir.
  - radio "Sayfa aralığı"
  - text: Sayfa aralığı
  - textbox "1-3,5"
  - alert: OCR başarısız oldu. Belge değişmedi.
  - button "Vazgeç"
  - button "OCR başlat"
  - paragraph: Doğruluk taramanın kalitesine bağlıdır; el yazısı tanınmaz. Sonuçta hata olabilir, önemli metinleri kontrol edin.
- banner:
  - strong: Sıddık PDF
  - button "Dosya"
  - button "Düzen"
  - button "Görünüm"
  - button "Yardım"
  - text: csp-tarama.pdf
  - button "Aç…"
  - button "Kaydet"
  - button "Geri Al" [disabled]
  - button "Yinele" [disabled]
  - button "Görüntüle"
  - button "Metni Düzenle"
  - button "Metin Ekle"
  - button "Görüntü Ekle"
  - button "Formu Doldur"
  - button "Çiz"
  - button "Not"
  - button "Vurgula"
  - button "İmza"
  - button "Filigran / Sayfa No"
  - button "Parola"
  - button "Sıkıştır"
  - button "OCR"
  - button "Sayfaları Düzenle"
  - button "Uzaklaştır"
  - text: 143%
  - button "Yakınlaştır"
  - button "Genişliğe sığdır"
  - spinbutton: "1"
  - text: / 1
  - button "Bul…"
- complementary: "1"
- img "Sayfa 1"
- complementary:
  - heading "Biçim" [level=3]
  - paragraph: Düzenlemek için bir metin bloğuna tıklayın. Uygulamak için ⌘↩, iptal için Esc.
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | import fs from "node:fs";
  3  | import * as mupdf from "mupdf";
  4  | import { PdfEngine } from "../../src/pdf-engine/engine";
  5  | 
  6  | const conf = JSON.parse(fs.readFileSync("src-tauri/tauri.conf.json", "utf8"));
  7  | const CSP: string = conf.app.security.csp;
  8  | 
  9  | test("CSP (uygulamadaki gerçek ilke): ihlal yok, dışarıya tek istek yok", async ({ page }) => {
  10 |   // 1) İlke kendi içinde dar: connect-src içinde hiçbir dış ana makine yok
  11 |   const connect = CSP.split(";").map((s) => s.trim()).find((s) => s.startsWith("connect-src"))!;
  12 |   expect(connect).not.toMatch(/https?:\/\/(?!ipc\.localhost)/);
  13 |   expect(CSP).not.toMatch(/'unsafe-eval'/);
  14 |   expect(CSP).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  15 | 
  16 |   // 2) Gerçek ilkeyle çalıştır
  17 |   await page.route("**/*", async (route) => {
  18 |     const res = await route.fetch();
  19 |     const headers = { ...res.headers() };
  20 |     if (route.request().resourceType() === "document") headers["content-security-policy"] = CSP;
  21 |     await route.fulfill({ response: res, headers });
  22 |   });
  23 |   const requested: string[] = [];
  24 |   page.on("request", (r) => requested.push(r.url()));
  25 |   await page.addInitScript(() => {
  26 |     (window as never as { __v: string[] }).__v = [];
  27 |     document.addEventListener("securitypolicyviolation", (e) => (window as never as { __v: string[] }).__v.push(`${e.violatedDirective} ${e.blockedURI}`));
  28 |   });
  29 |   page.on("dialog", (d) => void d.accept());
  30 |   const pageErrors: string[] = [];
  31 |   page.on("pageerror", (e) => pageErrors.push(e.message));
  32 | 
  33 |   await page.goto("/");
  34 |   // dosya aç (üretim derlemesinde test kancası yok: gerçek "Aç" akışı)
  35 |   const png = mupdf.Document.openDocument(fs.readFileSync("tests/fixtures/subset-tr.pdf"), "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.scale(3, 3), mupdf.ColorSpace.DeviceRGB, false, true).asPNG().slice();
  36 |   const e = new PdfEngine(async (f) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`)));
  37 |   e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
  38 |   e.insertBlankPage(1, 595.28, 841.89);
  39 |   await e.addImage(1, png, 0, 0, 595.28);
  40 |   e.deletePages([0]);
  41 |   fs.mkdirSync("tests/out", { recursive: true });
  42 |   fs.writeFileSync("tests/out/csp-tarama.pdf", e.save());
  43 |   const chooser = page.waitForEvent("filechooser");
  44 |   await page.getByTitle("Aç…").click();
  45 |   (await chooser).setFiles("tests/out/csp-tarama.pdf");
  46 |   await page.getByAltText("Sayfa 1").waitFor({ timeout: 30000 }).catch(async () => {
  47 |     throw new Error("sayfa açılmadı; ihlaller: " + JSON.stringify(await page.evaluate(() => (window as never as { __v: string[] }).__v)) + " hatalar: " + pageErrors.join(" | ") + " istekler: " + requested.slice(-8).join(" "));
  48 |   });
  49 | 
  50 |   // OCR (Worker + WASM + blob): CSP'ye en duyarlı özellik
  51 |   await page.getByTestId("ocrbtn").click();
  52 |   await page.getByTestId("ocr-start").click();
> 53 |   await expect(page.getByText(/OCR tamamlandı/)).toBeVisible({ timeout: 250000 });
     |                                                  ^ Error: expect(locator).toBeVisible() failed
  54 |   // Hakkında + lisans metni (aynı kaynaktan fetch)
  55 |   await page.getByRole("button", { name: "Yardım" }).click();
  56 |   await page.getByRole("button", { name: /Hakkında/ }).click();
  57 |   await page.getByTestId("about-licenses").click();
  58 |   await expect(page.getByTestId("notices")).toContainText("mupdf");
  59 | 
  60 |   expect(await page.evaluate(() => (window as never as { __v: string[] }).__v)).toEqual([]);
  61 |   expect(pageErrors).toEqual([]);
  62 |   const external = requested.filter((u) => { const x = new URL(u); return !["localhost", "127.0.0.1"].includes(x.hostname) && !["blob:", "data:"].includes(x.protocol); });
  63 |   expect(external).toEqual([]);
  64 | });
  65 | 
```