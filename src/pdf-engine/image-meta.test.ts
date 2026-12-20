import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";
import { exifOrientation, unsupportedImageMessage } from "./image-meta";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const jpg6 = new Uint8Array(fs.readFileSync("tests/fixtures/exif6.jpg")); // 200x100, sol üstte kırmızı kare, EXIF yönü 6 (90° sağa)

describe("görsel yönü ve biçimleri", () => {
  it("EXIF yönü okunur; JPEG olmayan veya etiketsiz → 1", () => {
    expect(exifOrientation(jpg6)).toBe(6);
    expect(exifOrientation(new Uint8Array(fs.readFileSync("tests/fixtures/logo.jpg")))).toBe(1);
    expect(exifOrientation(new Uint8Array(fs.readFileSync("tests/fixtures/logo.png")))).toBe(1);
    expect(exifOrientation(new Uint8Array([1, 2, 3]))).toBe(1);
  });
  it("WebP ve HEIC için anlaşılır ileti", () => {
    const webp = new Uint8Array([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8 "), 0, 0]);
    const heic = new Uint8Array([0, 0, 0, 24, ...Buffer.from("ftypheic"), 0, 0, 0, 0, 0, 0]);
    expect(unsupportedImageMessage(webp)).toMatch(/WebP/);
    expect(unsupportedImageMessage(heic)).toMatch(/HEIC/);
    expect(unsupportedImageMessage(jpg6)).toBeNull();
  });
  it("yön-6 fotoğraf dik görünecek şekilde yerleştirilir (kırmızı köşe SAĞ ÜSTTE, boyut 100x200 oranı)", () => {
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
    const o = e.addImage(0, jpg6, 100, 100, 100);
    expect(o.bbox[2] - o.bbox[0]).toBeCloseTo(100, 0);
    expect(o.bbox[3] - o.bbox[1]).toBeCloseTo(200, 0); // yan yatmış 200x100 değil, dik 100x200
    const png = e.renderPage(0, 1);
    const px = mupdf.Pixmap.prototype; void px;
    const pm = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 1, 1], false); void pm;
    const img = new mupdf.Image(png);
    const p = img.toPixmap();
    const at = (x: number, y: number) => { const n = p.getNumberOfComponents(); const i = (y * p.getWidth() + x) * n + 0; const s = p.getPixels(); return [s[i], s[i + 1], s[i + 2]]; };
    const [r, g] = at(Math.round(o.bbox[2] - 8), Math.round(o.bbox[1] + 8)); // sağ üst
    expect(r).toBeGreaterThan(200); expect(g).toBeLessThan(80);
    const [r2, g2] = at(Math.round(o.bbox[0] + 8), Math.round(o.bbox[1] + 8)); // sol üst: beyaz olmalı
    expect(r2).toBeGreaterThan(200); expect(g2).toBeGreaterThan(200);
  });
});

describe("görsel ön/arka sıra ve serbest döndürme", () => {
  const mk = () => { const e = new PdfEngine(loader); e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf"))); return e; };
  it("üst üste binen iki görselden biri taşınınca/silinince diğeri kaybolmaz", () => {
    const logo = new Uint8Array(fs.readFileSync("tests/fixtures/logo.png"));
    const e = mk();
    e.addImage(0, logo, 60, 200, 300); // büyük "arka plan"
    e.addImage(0, logo, 100, 220, 80); // üstteki küçük, tamamen içinde
    expect(e.getImages(0).length).toBe(2);
    const small = e.getImages(0).findIndex((i) => i.bbox[2] - i.bbox[0] < 100);
    e.transformImage(0, small, [1, 0, 0, 1, 10, 0]);
    expect(e.getImages(0).length).toBe(2); // büyük görsel hâlâ yerinde
    const small2 = e.getImages(0).findIndex((i) => i.bbox[2] - i.bbox[0] < 100);
    e.deleteImage(0, small2);
    const left = e.getImages(0);
    expect(left.length).toBe(1);
    expect(left[0].bbox[2] - left[0].bbox[0]).toBeGreaterThan(250);
  });
  it("arkaya alınan görsel kaybolmaz, en önde/arkada sırası değişir", () => {
    const logo = new Uint8Array(fs.readFileSync("tests/fixtures/logo.png"));
    const e = mk();
    e.addImage(0, logo, 60, 200, 300);
    e.addImage(0, logo, 100, 220, 80);
    const idx = e.getImages(0).findIndex((i) => i.bbox[2] - i.bbox[0] < 100);
    const back = e.arrangeImage(0, idx, "back");
    expect(back).not.toBeNull();
    const all = e.getImages(0);
    expect(all.length).toBe(2);
    expect(all[0].bbox[2] - all[0].bbox[0]).toBeLessThan(100); // arkaya alınan çizim sırasında ilk
  });
  it("arrangeImage geri alınır", () => {
    const e = mk();
    e.addImage(0, new Uint8Array(fs.readFileSync("tests/fixtures/logo.png")), 60, 60, 100);
    const n = e.getImages(0).length;
    e.arrangeImage(0, 0, "back");
    e.undo();
    expect(e.getImages(0).length).toBe(n);
  });
});
