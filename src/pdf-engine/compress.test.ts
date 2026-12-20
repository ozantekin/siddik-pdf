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
    const s = e.estimateCompression("small").after, b = e.estimateCompression("balanced").after, h = e.estimateCompression("high").after;
    expect(s).toBeLessThan(b);
    expect(b).toBeLessThan(h);
    const orig = e.save().length;
    e.compress("small");
    e.undo();
    expect(Math.abs(e.save().length - orig)).toBeLessThan(64); // aynı içerik; kayıt başlığındaki zaman damgası birkaç bayt oynatabilir
  });

  it("görselsiz belgede bozulmaz, boyut artmaz", () => {
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
    const r = e.estimateCompression("small");
    expect(r.images).toBe(0);
    expect(r.after).toBeLessThanOrEqual(r.before);
  });

  it("parolalı belgede koruma sürer", async () => {
    const e = await docWithBigImage();
    e.setPassword("abc123");
    e.compress("balanced");
    expect(mupdf.Document.openDocument(e.save(), "application/pdf").needsPassword()).toBe(true);
  });
});
