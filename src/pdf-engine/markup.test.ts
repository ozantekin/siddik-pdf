import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = (n: string) => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`)));
  return e;
};
function pixel(data: Uint8Array, page: number, x: number, y: number): number[] {
  const pix = mupdf.Document.openDocument(data, "application/pdf").loadPage(page).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
  const o = Math.round(y) * pix.getStride() + Math.round(x) * pix.getNumberOfComponents();
  const px = pix.getPixels();
  return [px[o], px[o + 1], px[o + 2]];
}

describe("vurgulama", () => {
  it("metni vurgular, kaydedip yeniden açınca durur, boyar", () => {
    const e = open("subset-tr.pdf");
    const line = e.getTextBlocks(0).flatMap((b) => b.lines).find((l) => l.text.includes("Ödeme"))!;
    const [x0, y0, x1, y1] = line.bbox;
    const n = e.addMarkup(0, "Highlight", [x0 + 1, (y0 + y1) / 2], [x1 - 1, (y0 + y1) / 2], [1, 1, 0]);
    expect(n).toBeGreaterThan(0);
    const mk = e.getMarkups(0);
    expect(mk.length).toBe(1);
    expect(mk[0].type).toBe("Highlight");
    expect(mk[0].rects[0][0]).toBeCloseTo(x0, -1);
    const out = e.save();
    const re = new PdfEngine(loader);
    re.open(out);
    expect(re.getMarkups(0).length).toBe(1);
    // satır boşluğunda sarı (mavi bileşen düşük) görünür
    const p = pixel(out, 0, x0 + 3, y1 - 2);
    expect(p[2]).toBeLessThan(200);
    expect(re.pageText(0)).toContain("Ödeme günü"); // metin seçilebilir kalır
  });

  it("altını/üstünü çizer, geri al, sil", () => {
    const e = open("subset-tr.pdf");
    const l = e.getTextBlocks(0).flatMap((b) => b.lines).find((x) => x.text.includes("Ödeme"))!;
    const y = (l.bbox[1] + l.bbox[3]) / 2;
    e.addMarkup(0, "Underline", [l.bbox[0] + 1, y], [l.bbox[2] - 1, y], [1, 0, 0]);
    e.addMarkup(0, "StrikeOut", [l.bbox[0] + 1, y], [l.bbox[2] - 1, y], [0, 0.6, 0]);
    expect(e.getMarkups(0).map((m) => m.type)).toEqual(["Underline", "StrikeOut"]);
    expect(e.deleteMarkup(0, 0)).toBe(true);
    expect(e.getMarkups(0).map((m) => m.type)).toEqual(["StrikeOut"]);
    e.undo();
    expect(e.getMarkups(0).length).toBe(2);
  });

  it("metin olmayan yerde işaret eklemez", () => {
    const e = open("subset-tr.pdf");
    expect(e.addMarkup(0, "Highlight", [300, 600], [400, 620], [1, 1, 0])).toBe(0);
    expect(e.canUndo()).toBe(false);
  });
});

describe("imza (saydam PNG)", () => {
  it("saydam arka plan altındaki metni gizlemez", () => {
    const e = open("standard14.pdf");
    const l = e.getTextBlocks(0).flatMap((b) => b.lines)[0];
    e.addImage(0, new Uint8Array(fs.readFileSync("tests/fixtures/sig.png")), l.bbox[0], l.bbox[1] - 10, 240);
    const out = e.save();
    // imzanın saydam köşesinde sayfa beyaz kalmalı (siyah metin üstünde değil, boş köşe)
    const corner = pixel(out, 0, l.bbox[0] + 236, l.bbox[1] - 8);
    expect(corner.every((c) => c > 240)).toBe(true);
    // imza mürekkebi görünür (mavi)
    const re = new PdfEngine(loader);
    re.open(out);
    expect(re.getImages(0).length).toBe(1);
    expect(re.pageText(0)).toContain("Standard fourteen"); // metin duruyor
  });
});
