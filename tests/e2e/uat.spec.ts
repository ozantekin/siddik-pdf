/**
 * Kullanıcı belgeleriyle uçtan uca kabul testi. Belgeler kişisel veri içerdiği için depoda yoktur
 * (`tests/private/uat/P1.pdf`…); dosya yoksa testler atlanır. Kanıt görüntüleri aynı klasörün altına yazılır.
 * Bu dosyada belge içeriği yazılmaz.
 */
import { expect, test, type Page } from "@playwright/test";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "../../src/pdf-engine/engine";

const DIR = "tests/private/uat";
const EV = `${DIR}/evidence`;
const DOCS = ["P1", "P2", "P3", "P4", "P5", "P6", "P7"];
const has = (d: string) => fs.existsSync(`${DIR}/${d}.pdf`);
const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = (b: Uint8Array) => {
  const e = new PdfEngine(loader);
  e.open(b.slice());
  return e;
};
const NEW = "İğşöç 12";
const NEW2 = "ÇĞİÖŞÜ ok";
const longName = (d: string) => `${d} Çiftçi Kayıt Belgesi (ÇKS) - Barkodlu & onaylı [son] 24.12.2026 ` + "çok uzun dosya adı ş ğ ü ö ı İ ".repeat(4) + "kopya.pdf";

test.use({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });

/** Konsol/sayfa hataları ve yerel olmayan ağ istekleri test sonunda boş olmalı. */
function watch(page: Page) {
  const bad: string[] = [];
  page.on("console", (m) => m.type() === "error" && bad.push("console: " + m.text().slice(0, 200)));
  page.on("pageerror", (e) => bad.push("pageerror: " + e.message));
  page.on("request", (r) => {
    if (!/^(http:\/\/localhost|blob:|data:)/.test(r.url())) bad.push("ağ: " + r.url().slice(0, 100));
  });
  return bad;
}

async function load(page: Page, data: Uint8Array, name: string) {
  await page.evaluate(([d, n]) => (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: n, data: Uint8Array.from(atob(d as string), (c) => c.charCodeAt(0)) }), [Buffer.from(data).toString("base64"), name]);
  await expect(page.getByTestId("doc-title")).toContainText(name.slice(0, 20));
  await expect(page.locator(".page img").first()).toBeVisible();
}

async function start(page: Page, data: Uint8Array, name: string) {
  await page.goto("/");
  await page.waitForFunction(() => "__loadFile" in window);
  await load(page, data, name);
}

async function download(page: Page): Promise<{ name: string; data: Uint8Array }> {
  const dl = page.waitForEvent("download");
  await page.getByTestId("savebtn").click();
  const d = await dl;
  return { name: d.suggestedFilename(), data: new Uint8Array(fs.readFileSync(await d.path())) };
}

const lines = (b: Uint8Array, p = 0) => open(b).getTextBlocks(p).flatMap((x) => x.lines.map((l) => l.text.replace(/\s+/g, "")));
const squash = (s: string) => s.replace(/\s+/g, "");

/** Sayfa ortasına (filigranın geçtiği yer) en yakın, tek satırlık, düzenlenebilir kutular. */
function targets(bytes: Uint8Array) {
  const e = open(bytes);
  const size = e.allPageSizes()[0];
  const blocks = e.getTextBlocks(0);
  const dist = (b: (typeof blocks)[number]) => Math.hypot((b.bbox[0] + b.bbox[2]) / 2 - size.width / 2, (b.bbox[1] + b.bbox[3]) / 2 - size.height / 2);
  const list = blocks.map((b, i) => ({ b, i })).filter(({ b }) => !b.locked && b.lines.length === 1 && b.lines[0].text.trim().length >= 4);
  list.sort((p, q) => dist(p.b) - dist(q.b));
  return { size, blocks, images: e.getImages(0), list };
}

/** Sayfa dışındaki kutu piksel farkı: düzenlenen kutunun çevresi dışında değişen piksel sayısı. */
function changedOutside(a: Uint8Array, b: Uint8Array, boxes: number[][]) {
  const render = (x: Uint8Array) => new mupdf.PDFDocument(x.slice()).loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, false, true);
  const pa = render(a), pb = render(b);
  const [w, h, st] = [pa.getWidth(), pa.getHeight(), pa.getStride()];
  const x = pa.getPixels(), y = pb.getPixels();
  let n = 0;
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      if (Math.abs(x[r * st + c] - y[r * st + c]) <= 40) continue;
      if (!boxes.some(([x0, y0, x1, y1]) => c >= x0 - 3 && c <= x1 + 12 && r >= y0 - 3 && r <= y1 + 3)) n++;
    }
  return n;
}

/** Yazılan yeni metnin kendi kutusu (eskisinden uzun olabilir): değişiklik yalnızca eski kutuda ve burada beklenir. */
const boxOf = (b: Uint8Array, text: string) => open(b).getTextBlocks(0).find((x) => x.lines.some((l) => squash(l.text).includes(squash(text))))!.bbox;

const block = (page: Page, i: number) => page.locator(".page").first().locator(".block").nth(i);
const editor = (page: Page) => page.getByTestId("text-editor");
const editMode = async (page: Page) => {
  await page.getByRole("button", { name: "Metni Düzenle" }).click();
  await expect(page.locator(".page").first().locator(".block").first()).toBeVisible();
};

/** Hiçbir kutunun üstünde olmayan, sayfa ortasına en yakın nokta. */
function emptySpot(t: ReturnType<typeof targets>) {
  const boxes = [...t.blocks.map((b) => b.bbox), ...t.images.map((i) => i.bbox)];
  const free = (x: number, y: number) => !boxes.some(([x0, y0, x1, y1]) => x > x0 - 6 && x < x1 + 6 && y > y0 - 8 && y < y1 + 8);
  for (let r = 0; r < 260; r += 10)
    for (let a = 0; a < 24; a++) {
      const x = t.size.width / 2 + r * Math.cos((a * Math.PI) / 12), y = t.size.height / 2 + r * Math.sin((a * Math.PI) / 12);
      if (x > 10 && y > 10 && x < t.size.width - 10 && y < t.size.height - 10 && free(x, y)) return { x, y };
    }
  throw new Error("boş nokta yok");
}

async function clickPage(page: Page, t: ReturnType<typeof targets>, p: { x: number; y: number }) {
  const el = page.locator(".page").first();
  await el.scrollIntoViewIfNeeded();
  const box = (await el.boundingBox())!;
  const z = box.width / t.size.width;
  await el.click({ position: { x: p.x * z, y: p.y * z } });
}

for (const doc of DOCS) {
  test.describe(doc, () => {
    test.skip(!has(doc), "özel belge yok");

    test(`${doc}: aç, uzun ad, düzenle, geri al, kaydet, yeniden aç, tekrar düzenle`, async ({ page }, info) => {
      test.setTimeout(180000);
      const tag = `${doc}-${info.project.name}`;
      const bad = watch(page);
      const src = new Uint8Array(fs.readFileSync(`${DIR}/${doc}.pdf`));
      const base = open(src).save();
      const t = targets(base);
      const name = longName(doc);
      await start(page, src, name);

      // açma + uzun ad
      await expect(page.getByText("üzerine çift tıklayın")).toBeVisible();
      await expect(page.locator(".thumb")).toHaveCount(open(src).pageCount());
      await expect(page.getByTestId("doc-title")).toHaveAttribute("title", name);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: `${EV}/${tag}-1-acik.png` });

      // görüntüleme kipinde yazıya çift tıklamak doğrudan o yazıyı açar
      const [first, second] = t.list;
      const old = first.b.lines[0].text;
      const sheet = page.locator(".page").first();
      const z = (await sheet.boundingBox())!.width / t.size.width;
      await sheet.dblclick({ position: { x: ((first.b.bbox[0] + first.b.bbox[2]) / 2) * z, y: ((first.b.bbox[1] + first.b.bbox[3]) / 2) * z } });
      await expect(editor(page)).toHaveValue(old);
      await editor(page).press("Escape");

      // doğru metin seçilir
      await block(page, first.i).click();
      await expect(editor(page)).toHaveValue(old);
      await page.screenshot({ path: `${EV}/${tag}-2-secili.png` });

      // Esc vazgeçer
      await editor(page).press("Escape");
      await expect(editor(page)).toHaveCount(0);
      await expect(page.getByTestId("savebtn")).not.toHaveClass(/unsaved/);

      // boş yere (filigranın geçtiği bölge) tıklamak hiçbir şeyi açmaz
      await clickPage(page, t, emptySpot(t));
      await expect(editor(page)).toHaveCount(0);

      // yaz, boş yere tıklayarak uygula
      await block(page, first.i).click();
      await editor(page).fill("");
      await editor(page).pressSequentially(NEW);
      await clickPage(page, t, emptySpot(t));
      await expect(editor(page)).toHaveCount(0);
      await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);

      // geri al / yinele
      await page.keyboard.press("ControlOrMeta+z");
      await expect(page.getByTitle("Yinele")).toBeEnabled();
      await page.keyboard.press("ControlOrMeta+Shift+z");
      await expect(page.getByTitle("Geri Al")).toBeEnabled();

      // kaydet → indirilen dosya
      const saved = await download(page);
      expect(saved.name.normalize("NFC")).toBe(name); // WebKit indirme adını ayrışık (NFD) verir
      await expect(page.getByTestId("savebtn")).not.toHaveClass(/unsaved/);
      const after = lines(saved.data);
      expect(after).toContain(squash(NEW));
      const lost = lines(base).filter((l) => l !== squash(old) && !after.some((a) => a.includes(l)));
      expect(lost.length, "kaybolan satır sayısı").toBe(0);
      expect(changedOutside(base, saved.data, [first.b.bbox, boxOf(saved.data, NEW)])).toBeLessThanOrEqual(4);
      const wm = (b: Uint8Array) => squash(open(b).pageText(0)).split("AMAÇLIDIR").length;
      expect(wm(saved.data)).toBe(wm(base));

      // indirileni yeniden aç, başka bir yazıyı düzenle, yine kaydet
      await load(page, saved.data, `${doc} indirilen.pdf`);
      await editMode(page);
      const t2 = targets(saved.data);
      const next = t2.list.find(({ b }) => Math.abs(b.bbox[1] - second.b.bbox[1]) < 1 && Math.abs(b.bbox[0] - second.b.bbox[0]) < 1)!;
      await block(page, next.i).click();
      await expect(editor(page)).toHaveValue(second.b.lines[0].text);
      await editor(page).fill(NEW2);
      await editor(page).press("ControlOrMeta+Enter");
      await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
      const saved2 = await download(page);
      const after2 = lines(saved2.data);
      expect(after2).toContain(squash(NEW));
      expect(after2).toContain(squash(NEW2));
      expect(changedOutside(saved.data, saved2.data, [second.b.bbox, boxOf(saved2.data, NEW2)])).toBeLessThanOrEqual(4);
      await load(page, saved2.data, `${doc} son.pdf`);
      await page.screenshot({ path: `${EV}/${tag}-3-yeniden-acik.png` });
      expect(bad).toEqual([]);
    });

    test(`${doc}: yakınlaştırma, gezinme, arama, sayfa döndürme, metin ekleme`, async ({ page }, info) => {
      test.setTimeout(180000);
      const tag = `${doc}-${info.project.name}`;
      const bad = watch(page);
      const src = new Uint8Array(fs.readFileSync(`${DIR}/${doc}.pdf`));
      const base = open(src).save();
      const t = targets(base);
      const n = open(src).pageCount();
      await start(page, src, `${doc}.pdf`);
      await editMode(page);

      // farklı yakınlaştırmada aynı tıklama aynı yazıyı açar
      const first = t.list[0];
      for (const [button, times] of [["Uzaklaştır", 3], ["Yakınlaştır", 6]] as const) {
        for (let k = 0; k < times; k++) await page.getByTitle(button).click();
        await block(page, first.i).click();
        await expect(editor(page)).toHaveValue(first.b.lines[0].text);
        await editor(page).press("Escape");
      }
      await page.getByRole("button", { name: "Genişliğe sığdır" }).click();

      // gezinme
      await page.locator(".pg").fill(String(n));
      await expect(page.locator(".thumb").nth(n - 1)).toHaveClass(/active/);
      await page.locator(".thumb").first().click();
      await expect(page.locator(".pg")).toHaveValue("1");

      // arama (Türkçe harfli bir sözcük)
      const word = open(src).pageText(0).split(/\s+/).find((w) => /^[A-Za-zÇĞİÖŞÜçğıöşü]{4,}$/.test(w) && /[ÇĞİÖŞÜçğıöşü]/.test(w))!;
      await page.getByTitle("Bul…", { exact: true }).click();
      await page.getByPlaceholder("Belgede ara").fill(word);
      await page.keyboard.press("Enter");
      await expect(page.getByText(/sayfa · \d+ eşleşme/)).toBeVisible();
      await expect(page.locator(".hit").first()).toBeVisible();
      await page.getByPlaceholder("Belgede ara").press("Escape");

      // metin ekleme: tıklanan yere, düz
      await page.getByRole("button", { name: "Metin Ekle" }).click();
      const spot = emptySpot(t);
      await clickPage(page, t, spot);
      await editor(page).fill("Ek not ğ");
      await editor(page).press("ControlOrMeta+Enter");
      await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
      const added = open((await download(page)).data).getTextBlocks(0).find((b) => b.lines.some((l) => squash(l.text).includes("Eknot")))!;
      expect(added, "eklenen yazı bulunamadı (ters ya da sayfa dışında olabilir)").toBeTruthy();
      expect(Math.abs(added.bbox[0] - spot.x)).toBeLessThan(4);
      expect(Math.abs(added.bbox[1] - spot.y)).toBeLessThan(8);
      await page.screenshot({ path: `${EV}/${tag}-4-eklenen.png` });

      // sayfayı döndür → geri al
      await page.getByRole("button", { name: "Sayfaları Düzenle" }).click();
      await expect(page.getByTestId("pcard")).toHaveCount(n);
      await page.getByTestId("pcard").first().click();
      await page.getByRole("button", { name: "Sağa" }).click();
      await expect(page.getByTitle("Geri Al")).toBeEnabled();
      await page.screenshot({ path: `${EV}/${tag}-5-dondurulmus.png` });
      const rotated = open((await download(page)).data).allPageSizes()[0];
      expect(Math.round(rotated.width)).toBe(Math.round(t.size.height));
      await page.getByTitle("Geri Al").click();
      expect(bad).toEqual([]);
    });
  });
}

test.describe("belgeler arası özellikler", () => {
  test.skip(!DOCS.every(has), "özel belge yok");
  const read = (d: string) => new Uint8Array(fs.readFileSync(`${DIR}/${d}.pdf`));

  test("büyük belge (P5): açma ve düzenleme süresi", async ({ page }) => {
    const bad = watch(page);
    const t = targets(open(read("P5")).save());
    let at = Date.now();
    await start(page, read("P5"), "P5.pdf");
    const opened = Date.now() - at;
    await editMode(page);
    await block(page, t.list[0].i).click();
    await editor(page).fill(NEW);
    at = Date.now();
    await editor(page).press("ControlOrMeta+Enter");
    await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
    const edited = Date.now() - at;
    console.log(`P5 açma ${opened} ms, düzenleme ${edited} ms`);
    expect(opened).toBeLessThan(5000);
    expect(edited).toBeLessThan(2000);
    expect(bad).toEqual([]);
  });

  test("kaydedilmemiş değişiklik sorulur; PDF olmayan dosyada anlaşılır mesaj", async ({ page }) => {
    const t = targets(open(read("P3")).save());
    await start(page, read("P3"), "P3.pdf");
    await editMode(page);
    await block(page, t.list[0].i).click();
    await editor(page).fill(NEW);
    // düzenleme kutusu AÇIKKEN başka dosya açmak: yazılan kaybolmadan soru gelmeli
    let asked = "";
    page.once("dialog", (d) => { asked = d.message(); void d.dismiss(); });
    await page.evaluate(() => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "baska.pdf", data: new Uint8Array([1, 2, 3]) }));
    await expect.poll(() => asked).not.toBe("");
    await expect(page.getByTestId("doc-title")).toContainText("P3.pdf");
    page.once("dialog", (d) => void d.accept());
    await page.evaluate(() => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "resim.pdf", data: new TextEncoder().encode("bu bir pdf değil") }));
    await expect(page.getByText("Bu dosya bir PDF değil.")).toBeVisible();
  });

  test("sıkıştır (P2, P5): görünüm korunur", async ({ page }) => {
    for (const d of ["P2", "P5"]) {
      await start(page, read(d), `${d}.pdf`);
      await page.getByTestId("compressbtn").click();
      await expect(page.getByTestId("est")).toContainText(/MB|KB/, { timeout: 60000 });
      await page.screenshot({ path: `${EV}/${d}-sikistir.png` });
      const apply = page.getByTestId("compress-apply");
      if (await page.getByTestId("gain-ok").count()) await page.getByTestId("gain-ok").check();
      if (await apply.isEnabled()) {
        await apply.click();
        await expect(page.getByTestId("compress-apply")).toHaveCount(0, { timeout: 60000 });
        const out = (await download(page)).data;
        const base = open(read(d)).save();
        expect(lines(out)).toEqual(lines(base));
        expect(out.length).toBeLessThanOrEqual(base.length);
      }
    }
  });

  test("parola (P1): koy, yeniden aç, parola sorulur ve açılır", async ({ page }) => {
    await start(page, read("P1"), "P1.pdf");
    await page.getByTestId("protectbtn").click();
    await page.getByTestId("pw-use-user").check();
    await page.getByTestId("pw-new").fill("deneme-1234");
    await page.getByTestId("pw-again").fill("deneme-1234");
    await page.getByTestId("pw-apply").click();
    await expect(page.getByTestId("protectbtn")).toContainText("✓");
    const saved = await download(page);
    await page.evaluate((d) => void (window as never as { __loadFile: (f: unknown) => Promise<void> }).__loadFile({ name: "P1 parolali.pdf", data: new Uint8Array(d) }), [...saved.data]);
    await page.getByTestId("open-pw").fill("deneme-1234");
    await page.getByTestId("open-pw-ok").click();
    await expect(page.getByTestId("doc-title")).toContainText("P1 parolali.pdf");
  });

  test("birleştir (P1 + P3) ve yazdır penceresi", async ({ page }) => {
    await start(page, read("P1"), "P1.pdf");
    await page.getByRole("button", { name: "Sayfaları Düzenle" }).click();
    await page.getByTestId("merge-open").click();
    for (const d of ["P1", "P3"]) {
      const chooser = page.waitForEvent("filechooser");
      await page.getByTestId("merge-add").click();
      await (await chooser).setFiles(`${DIR}/${d}.pdf`);
    }
    await expect(page.getByTestId("merge-go")).toBeEnabled();
    const dl = page.waitForEvent("download");
    await page.getByTestId("merge-go").click();
    const merged = open(new Uint8Array(fs.readFileSync(await (await dl).path())));
    expect(merged.pageCount()).toBe(1 + open(read("P3")).pageCount());
    await page.keyboard.press("ControlOrMeta+p");
    await expect(page.getByTestId("print-go")).toBeVisible();
  });

  test("uzun yol: karşılama ekranında taşmaz, tam yol ipucunda", async ({ page }) => {
    const path = `/Users/ornek/${"Çok Uzun Klasör Adı ş ğ ü/".repeat(4)}${longName("P1")}`;
    await page.addInitScript((p) => localStorage.setItem("recent", JSON.stringify([p])), path);
    await page.setViewportSize({ width: 800, height: 600 });
    await page.goto("/");
    const item = page.getByTestId("welcome-recent").getByRole("button");
    await expect(item).toHaveAttribute("title", path);
    expect((await item.boundingBox())!.width).toBeLessThanOrEqual(800);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `${EV}/karsilama-uzun-ad.png` });
  });

  test("görsel silme (P2): yalnızca seçilen görsel gider, yazılar kalır", async ({ page }) => {
    const bad = watch(page);
    const base = open(read("P2")).save();
    const before = open(base).getImages(0);
    await start(page, read("P2"), "P2.pdf");
    await editMode(page);
    await expect(page.getByTestId("imgbox")).toHaveCount(before.length);
    await page.getByTestId("imgbox").first().click();
    await page.keyboard.press("Shift+ArrowDown"); // 10 pt taşı
    await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
    const moved = open((await download(page)).data).getImages(0);
    expect(moved.length).toBe(before.length);
    expect(moved.some((m) => Math.abs(m.bbox[1] - before[0].bbox[1] - 10) < 1 && Math.abs(m.bbox[0] - before[0].bbox[0]) < 1)).toBe(true);
    await page.getByTitle("Geri Al").click();
    await expect(page.getByTitle("Yinele")).toBeEnabled();
    await expect(async () => {
      await page.getByTestId("imgbox").first().click();
      await expect(page.getByTestId("imgbox").first()).toHaveClass(/sel/, { timeout: 1000 });
    }).toPass();
    await page.keyboard.press("Delete");
    await expect(page.getByTestId("imgbox")).toHaveCount(before.length - 1);
    const saved = (await download(page)).data;
    expect(open(saved).getImages(0).length).toBe(before.length - 1);
    expect(lines(saved)).toEqual(lines(base));
    expect(changedOutside(base, saved, [before[0].bbox])).toBeLessThanOrEqual(4);
    await page.screenshot({ path: `${EV}/P2-gorsel-silindi.png` });
    expect(bad).toEqual([]);
  });

  test("uzun metin uyarır, tüm yazı silinebilir ve geri alınır (P3)", async ({ page }) => {
    const bad = watch(page);
    const base = open(read("P3")).save();
    const t = targets(base);
    const first = t.list[0];
    await start(page, read("P3"), "P3.pdf");
    await editMode(page);
    await block(page, first.i).click();
    await editor(page).fill("çok uzun bir açıklama ğüşiöç ".repeat(12));
    await editor(page).press("ControlOrMeta+Enter");
    await expect(page.getByText(/taşıyor|sığmadı|sığmıyor/)).toBeVisible();
    await page.screenshot({ path: `${EV}/P3-uzun-metin.png` });
    await page.getByTitle("Geri Al").click();
    await expect(page.getByTitle("Yinele")).toBeEnabled();
    // geri alınan sayfanın kutuları yenilenene kadar yeniden dene
    await expect(async () => {
      if (await editor(page).count()) await editor(page).press("Escape");
      await block(page, first.i).click();
      await expect(editor(page)).toHaveValue(first.b.lines[0].text, { timeout: 1000 });
    }).toPass();
    await page.getByTestId("delete-text").click();
    await expect(editor(page)).toHaveCount(0);
    await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
    const saved = (await download(page)).data;
    expect(lines(saved)).not.toContain(squash(first.b.lines[0].text));
    expect(changedOutside(base, saved, [first.b.bbox])).toBeLessThanOrEqual(4);
    expect(bad).toEqual([]);
  });

  test("vurgulama (P3): filigran altındaki yazıda yalnızca seçilen satır işaretlenir", async ({ page }) => {
    const bad = watch(page);
    const t = targets(open(read("P3")).save());
    const b = t.list[0].b;
    await start(page, read("P3"), "P3.pdf");
    await page.getByRole("button", { name: "İşaretle" }).click();
    const layer = page.getByTestId("mlayer").first();
    const box = (await layer.boundingBox())!;
    const z = box.width / t.size.width;
    const y = box.y + ((b.bbox[1] + b.bbox[3]) / 2) * z;
    await page.mouse.move(box.x + (b.bbox[0] + 1) * z, y);
    await page.mouse.down();
    await page.mouse.move(box.x + (b.bbox[2] - 1) * z, y, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
    await page.screenshot({ path: `${EV}/P3-vurgu.png` });
    const doc = new mupdf.PDFDocument((await download(page)).data.slice());
    const marks = doc.loadPage(0).getAnnotations();
    expect(marks.length).toBe(1);
    const [x0, y0, x1, y1] = marks[0].getBounds();
    expect(x0).toBeGreaterThan(b.bbox[0] - 6);
    expect(x1).toBeLessThan(b.bbox[2] + 6);
    expect(y0).toBeGreaterThan(b.bbox[1] - 6);
    expect(y1).toBeLessThan(b.bbox[3] + 6);
    expect(bad).toEqual([]);
  });

  test("filigran ve sayfa numarası (P3): düz ve sayfada; sonrasında düzenleme çalışır", async ({ page }) => {
    const bad = watch(page);
    const t = targets(open(read("P3")).save());
    await start(page, read("P3"), "P3.pdf");
    await page.getByTestId("stampbtn").click();
    await page.getByTestId("tab-pn").click();
    await page.getByTestId("stamp-apply").click();
    await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
    await page.getByTestId("stampbtn").click().catch(() => {});
    await page.getByTestId("tab-wm").click();
    await page.getByTestId("wm-text").fill("TASLAK");
    await page.getByTestId("stamp-apply").click();
    await page.keyboard.press("Escape");
    const saved = (await download(page)).data;
    const e = open(saved);
    expect(e.pageText(0)).toContain("TASLAK");
    expect(e.pageText(0)).toContain("AMAÇLIDIR");
    await load(page, saved, "P3 damgali.pdf");
    await editMode(page);
    const again = targets(saved);
    const same = again.list.find(({ b }) => b.lines[0].text === t.list[0].b.lines[0].text)!;
    await block(page, same.i).click();
    await editor(page).fill(NEW);
    await editor(page).press("ControlOrMeta+Enter");
    await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
    const last = open((await download(page)).data).pageText(0);
    expect(last).toContain("TASLAK");
    expect(last).toContain("AMAÇLIDIR");
    await page.screenshot({ path: `${EV}/P3-damga.png` });
    expect(bad).toEqual([]);
  });

  test("sayfa silme ve geri alma (P4)", async ({ page }) => {
    const bad = watch(page);
    const n = open(read("P4")).pageCount();
    await start(page, read("P4"), "P4.pdf");
    await page.getByRole("button", { name: "Sayfaları Düzenle" }).click();
    await page.getByTestId("pcard").nth(1).click();
    await page.getByRole("button", { name: "Sil", exact: true }).click();
    await expect(page.getByTestId("pcard")).toHaveCount(n - 1);
    expect(open((await download(page)).data).pageCount()).toBe(n - 1);
    await page.getByTitle("Geri Al").click();
    await expect(page.getByTestId("pcard")).toHaveCount(n);
    expect(bad).toEqual([]);
  });

  test("görsel ekleme (P3): sayfanın içinde ve düz durur", async ({ page }) => {
    const bad = watch(page);
    const before = open(read("P3")).getImages(0);
    await start(page, read("P3"), "P3.pdf");
    // üst yarısı siyah, alt yarısı beyaz görsel: ters yerleşirse anlaşılır
    const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 100, 100], false);
    pix.clear(255);
    pix.getPixels().fill(0, 0, 50 * pix.getStride());
    const chooser = page.waitForEvent("filechooser");
    await page.getByRole("button", { name: "Görüntü Ekle" }).click();
    await (await chooser).setFiles({ name: "isaret.png", mimeType: "image/png", buffer: Buffer.from(pix.asPNG()) });
    await expect(page.getByTestId("savebtn")).toHaveClass(/unsaved/);
    const saved = (await download(page)).data;
    const e = open(saved);
    const added = e.getImages(0).find((i) => !before.some((b) => Math.abs(b.bbox[0] - i.bbox[0]) < 1 && Math.abs(b.bbox[1] - i.bbox[1]) < 1))!;
    const [x0, y0, x1, y1] = added.bbox;
    const size = e.allPageSizes()[0];
    expect(x0 >= 0 && y0 >= 0 && x1 <= size.width && y1 <= size.height).toBe(true);
    const r = new mupdf.PDFDocument(saved.slice()).loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceGray, false, true);
    const at = (x: number, y: number) => r.getPixels()[Math.round(y) * r.getStride() + Math.round(x)];
    expect(at((x0 + x1) / 2, y0 + (y1 - y0) * 0.25)).toBeLessThan(60);
    expect(at((x0 + x1) / 2, y0 + (y1 - y0) * 0.75)).toBeGreaterThan(200);
    await page.screenshot({ path: `${EV}/P3-gorsel-eklendi.png` });
    expect(bad).toEqual([]);
  });

  for (const [w, h] of [[1024, 700], [800, 600]] as const) {
    test(`küçük ekran ${w}×${h}: araç çubuğu ve düzenleme kullanılır`, async ({ page }) => {
      await page.setViewportSize({ width: w, height: h });
      const t = targets(open(read("P1")).save());
      await start(page, read("P1"), longName("P1"));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await editMode(page);
      await block(page, t.list[0].i).click();
      await expect(editor(page)).toBeVisible();
      await expect(page.getByRole("button", { name: /^Uygula/ })).toBeVisible();
      await page.screenshot({ path: `${EV}/P1-${w}x${h}.png` });
    });
  }
});
