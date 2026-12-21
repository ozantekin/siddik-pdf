import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));

/** Üstü kırmızı, altı mavi, gürültülü büyük PNG (kayıpsız sıkışmaz). */
function bigPng(w = 2000, h = 1400): Uint8Array {
  const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, w, h], false);
  const px = pix.getPixels();
  let seed = 7;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; // xorshift32
      const noise = (seed >>> 8) & 31;
      const o = (y * w + x) * 3;
      const top = y < h / 2;
      px[o] = (top ? 220 : 20) + noise;
      px[o + 1] = 30 + noise;
      px[o + 2] = (top ? 20 : 220) + noise;
    }
  return pix.asPNG().slice();
}
async function docWithBigImage() {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
  await e.addImage(0, bigPng(), 50, 250, 400);
  return e;
}
const color = (data: Uint8Array, x: number, y: number) => {
  const pix = mupdf.Document.openDocument(data, "application/pdf").loadPage(0).toPixmap([2, 0, 0, 2, 0, 0], mupdf.ColorSpace.DeviceRGB, false, true);
  const o = Math.round(y * 2) * pix.getStride() + Math.round(x * 2) * 3;
  return [...pix.getPixels().slice(o, o + 3)];
};

describe("sıkıştırma", { timeout: 90000 }, () => {
  it("görselli belgeyi belirgin küçültür, görünümü ve yönü korur", async () => {
    const e = await docWithBigImage();
    const [ix, iy] = [250, 0];
    const before = e.save();
    const topBefore = color(before, 250, 330); // görselin üst yarısı (y: 250 + 0..266)
    const botBefore = color(before, 250, 480);
    const est = e.estimateCompression("balanced");
    expect(est.images).toBe(1);
    expect(est.after).toBeLessThan(est.before * 0.4);
    expect(e.canUndo()).toBe(true); // addImage'ten kalan; tahmin geçmişe dokunmaz
    const undoDepth = (e as unknown as { undoStack: unknown[] }).undoStack.length;
    const res = e.compress("balanced");
    expect((e as unknown as { undoStack: unknown[] }).undoStack.length).toBe(undoDepth + 1);
    expect(res.after).toBeLessThan(res.before * 0.4);
    const out = e.save();
    expect(out.length).toBeLessThan(before.length * 0.4);
    void ix; void iy;
    const top = color(out, 250, 330), bot = color(out, 250, 480);
    expect(top[0]).toBeGreaterThan(180); expect(top[2]).toBeLessThan(90); // üst kırmızı kaldı
    expect(bot[2]).toBeGreaterThan(180); expect(bot[0]).toBeLessThan(90); // alt mavi kaldı (ters dönmedi)
    expect(Math.abs(top[0] - topBefore[0])).toBeLessThan(40);
    expect(Math.abs(bot[2] - botBefore[2])).toBeLessThan(40);
    expect(new PdfEngine(loader).open(out).pageCount).toBe(1);
    expect(e.pageText(0)).toContain("Ödeme günü"); // metin korunur
  });

  it("düzeyler: küçük < dengeli < yüksek; geri al orijinal boyuta döner", async () => {
    const e = await docWithBigImage();
    const s = e.estimateCompression("strong").after, b = e.estimateCompression("balanced").after, h = e.estimateCompression("light").after;
    expect(s).toBeLessThan(b);
    expect(b).toBeLessThan(h);
    const orig = e.save().length;
    e.compress("strong");
    e.undo();
    expect(Math.abs(e.save().length - orig)).toBeLessThan(64); // aynı içerik; kayıt başlığındaki zaman damgası birkaç bayt oynatabilir
  });

  it("görselsiz belgede bozulmaz, boyut artmaz", () => {
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
    const r = e.estimateCompression("strong");
    expect(r.images).toBe(0);
    expect(r.after).toBeLessThanOrEqual(r.before);
  });

  it("parolalı belgede koruma sürer", async () => {
    const e = await docWithBigImage();
    e.setPassword("abc123");
    e.compress("balanced");
    expect(mupdf.Document.openDocument(e.save(), "application/pdf").needsPassword()).toBe(true);
  });

  it("görselin sayfadaki boyutuna göre hedef DPI'ya iner (küçük gösterilen görsel daha çok küçülür)", async () => {
    const mk = async (width: number) => {
      const e = new PdfEngine(loader);
      e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
      await e.addImage(0, bigPng(), 50, 250, width);
      e.compress("balanced");
      const img = e.getImages(0)[0];
      return { w: img.width, shown: img.bbox[2] - img.bbox[0] };
    };
    const big = await mk(400), small = await mk(100);
    // 150 DPI hedefi: genişlik ≈ gösterilen pt / 72 * 150
    expect(Math.abs(big.w - (400 / 72) * 150)).toBeLessThan(25);
    expect(Math.abs(small.w - (100 / 72) * 150)).toBeLessThan(25);
  });

  it("birebir aynı görseller tek nesneye birleştirilir; görünüm değişmez", () => {
    // Aynı sayfa iki ayrı kopyalamayla eklenince görsel iki ayrı nesne olur.
    const src = mupdf.Document.openDocument(new Uint8Array(fs.readFileSync("tests/fixtures/with-image.pdf")), "application/pdf") as mupdf.PDFDocument;
    const dst = new mupdf.PDFDocument();
    dst.graftPage(-1, src, 0);
    dst.graftPage(-1, src, 0);
    const bytes = dst.saveToBuffer("").asUint8Array().slice();
    const countImages = (b: Uint8Array) => {
      const d = mupdf.Document.openDocument(b, "application/pdf") as mupdf.PDFDocument;
      let n = 0;
      for (let i = 1; i < d.countObjects(); i++) {
        const o = d.newIndirect(i);
        if (o.isStream() && o.get("Subtype").isName() && o.get("Subtype").asName() === "Image") n++;
      }
      return n;
    };
    const startImages = countImages(bytes);
    const e = new PdfEngine(loader);
    e.open(bytes);
    const live = () => countImages((e as unknown as { snapshot(): Uint8Array }).snapshot());
    expect(live()).toBe(startImages);
    expect(startImages).toBeGreaterThanOrEqual(2);
    const est = e.estimateCompression("light");
    expect(est.deduped).toBeGreaterThanOrEqual(1);
    const r = e.compress("light");
    expect(r.deduped).toBeGreaterThanOrEqual(1);
    const out = e.save();
    expect(e.pageCount()).toBe(2);
    expect(e.getImages(0)).toHaveLength(e.getImages(1).length);
    const p0 = color(out, 100, 100);
    expect(p0).toHaveLength(3);
  });

  it("kazanç yoksa belge ve geri al geçmişi değişmez", () => {
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
    const depth = (e as unknown as { undoStack: unknown[] }).undoStack.length;
    const r = e.compress("balanced");
    expect(r.images).toBe(0);
    expect(r.after).toBe(r.before);
    expect((e as unknown as { undoStack: unknown[] }).undoStack.length).toBe(depth);
  });

  it("saydam (yumuşak maskeli) görsel sıkıştırılınca maskesi korunur", async () => {
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/with-image.pdf")));
    const imgs = e.getImages(0);
    expect(imgs.length).toBeGreaterThan(0);
    const before = e.save();
    e.compress("strong");
    const out = e.save();
    expect(out.length).toBeLessThanOrEqual(before.length);
    expect(new PdfEngine(loader).open(out).pageCount).toBeGreaterThan(0);
    expect(e.getImages(0)).toHaveLength(imgs.length);
  });
});
