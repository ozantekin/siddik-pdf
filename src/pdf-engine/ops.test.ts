import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "./engine";

const fx = (n: string) => new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`));
const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = (n = "with-image.pdf") => {
  const e = new PdfEngine(loader);
  e.open(fx(n));
  return e;
};
const wh = (b: number[]) => [b[2] - b[0], b[3] - b[1]];

describe("görseller", () => {
  it("bulur", () => {
    const [img] = open().getImages(0);
    expect(img).toBeTruthy();
    expect(wh(img.bbox)[0]).toBeCloseTo(200, 0);
    expect(wh(img.bbox)[1]).toBeCloseTo(100, 0);
  });
  it("taşır (metin ve görsel korunur)", () => {
    const e = open();
    const before = e.getImages(0)[0];
    const moved = e.transformImage(0, 0, [1, 0, 0, 1, 50, 30])!;
    expect(moved.bbox[0]).toBeCloseTo(before.bbox[0] + 50, 0);
    expect(moved.bbox[1]).toBeCloseTo(before.bbox[1] + 30, 0);
    expect(e.getImages(0).length).toBe(1);
    expect(e.pageText(0)).toContain("Görselli belge: şğıİöüç");
  });
  it("orantılı boyutlandırır", () => {
    const e = open();
    const b = e.getImages(0)[0].bbox;
    const r = e.transformImage(0, 0, [0.5, 0, 0, 0.5, b[0] * 0.5, b[1] * 0.5])!;
    expect(wh(r.bbox)[0]).toBeCloseTo(100, 0);
    expect(wh(r.bbox)[1]).toBeCloseTo(50, 0);
  });
  it("90° döndürür", () => {
    const e = open();
    const b = e.getImages(0)[0].bbox;
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
    const r = e.transformImage(0, 0, [0, 1, -1, 0, cx + cy, cy - cx])!;
    expect(wh(r.bbox)[0]).toBeCloseTo(100, 0);
    expect(wh(r.bbox)[1]).toBeCloseTo(200, 0);
  });
  it("siler", () => {
    const e = open();
    expect(e.deleteImage(0, 0)).toBe(true);
    expect(e.getImages(0).length).toBe(0);
    expect(e.pageText(0)).toContain("Görselli belge");
    e.undo();
    expect(e.getImages(0).length).toBe(1);
  });
  it("ekler (PNG ve JPG) ve değiştirir; kaydet-yeniden aç", () => {
    const e = open("standard14.pdf");
    const a = e.addImage(0, fx("logo.png"), 100, 200, 150);
    expect(wh(a.bbox)[0]).toBeCloseTo(150, 0);
    expect(wh(a.bbox)[1]).toBeCloseTo(75, 0);
    e.addImage(0, fx("logo.jpg"), 300, 400, 100);
    expect(e.getImages(0).length).toBe(2);
    e.replaceImage(0, 0, fx("logo.jpg"));
    const re = new PdfEngine(loader);
    re.open(e.save());
    expect(re.getImages(0).length).toBe(2);
    expect(re.renderPage(0, 1).length).toBeGreaterThan(1000);
  });
  it("silinen görselin verisi kaydedilen dosyada kalmaz; kaydetmek canlı belgeyi bozmaz", () => {
    const e = open();
    const full = e.save().length;
    e.deleteImage(0, 0);
    expect(e.save().length).toBeLessThan(full - 200);
    e.transformImage(0, 0, [1, 0, 0, 1, 0, 0]); // görsel yok: null döner, hata vermez
    expect(e.getTextBlocks(0).length).toBeGreaterThan(0);
  });
  it("geçersiz görseli Türkçe hatayla reddeder", () => {
    expect(() => open().addImage(0, new Uint8Array([1, 2, 3]), 0, 0, 50)).toThrow(/okunamadı/);
  });
});

describe("sayfalar", () => {
  it("döndürür", () => {
    const e = open();
    const [w, h] = [e.pageInfo(0).width, e.pageInfo(0).height];
    const { sizes } = e.rotatePages([0], 90);
    expect(sizes[0].width).toBeCloseTo(h, 0);
    expect(sizes[0].height).toBeCloseTo(w, 0);
  });
  it("siler (son sayfa korunur) + geri al", () => {
    const e = open();
    expect(e.deletePages([1]).sizes.length).toBe(2);
    expect(e.pageText(1)).toContain("Üçüncü");
    expect(() => e.deletePages([0, 1])).toThrow();
    e.undo();
    expect(e.pageCount()).toBe(3);
  });
  it("sıralar", () => {
    const e = open();
    e.reorderPages([2, 0, 1]);
    expect(e.pageText(0)).toContain("Üçüncü");
    expect(e.pageText(2)).toContain("İkinci");
  });
  it("boş sayfa ekler", () => {
    const e = open();
    e.insertBlankPage(1);
    expect(e.pageCount()).toBe(4);
    expect(e.pageText(1).trim()).toBe("");
  });
  it("birleştirir ve ayıklar", () => {
    const e = open();
    e.insertPagesFrom(fx("subset-tr.pdf"), e.pageCount());
    expect(e.pageCount()).toBe(4);
    expect(e.pageText(3)).toContain("Resmi Yazı");
    const ex = new PdfEngine(loader);
    ex.open(e.extractPages([3, 1]));
    expect(ex.pageCount()).toBe(2);
    expect(ex.pageText(0)).toContain("Resmi Yazı");
    expect(ex.pageText(1)).toContain("İkinci");
    e.insertPagesFrom(fx("subset-tr.pdf"), 0, [0]);
    expect(e.pageText(0)).toContain("Resmi Yazı");
  });
});
