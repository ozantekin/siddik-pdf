import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
  return e;
};
const px = (data: Uint8Array, x: number, y: number) => {
  const pix = mupdf.Document.openDocument(data, "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
  const o = Math.round(y) * pix.getStride() + Math.round(x) * 3;
  return [...pix.getPixels().slice(o, o + 3)];
};

describe("serbest çizim", () => {
  it("çizgiyi doğru yere çizer, kaydedince korur", () => {
    const e = open();
    expect(e.addInk(0, [[[100, 500], [200, 500], [300, 500]]], [1, 0, 0], 6)).toBeGreaterThanOrEqual(0);
    const ink = e.getInks(0);
    expect(ink.length).toBe(1);
    expect(ink[0].width).toBeCloseTo(6, 1);
    expect(ink[0].strokes[0].length).toBe(3);
    const out = e.save();
    const p = px(out, 200, 500); // çizginin tam üstü
    expect(p[0]).toBeGreaterThan(200); expect(p[1]).toBeLessThan(80);
    const away = px(out, 200, 560); // uzak: beyaz
    expect(away.every((c) => c > 240)).toBe(true);
    const re = new PdfEngine(loader);
    re.open(out);
    expect(re.getInks(0)[0].strokes[0][1][0]).toBeCloseTo(200, 0);
  });

  it("birden çok darbe, tek nokta (nokta), boş darbe; sil ve geri al", () => {
    const e = open();
    expect(e.addInk(0, [], [0, 0, 0], 2)).toBe(-1);
    expect(e.canUndo()).toBe(false);
    e.addInk(0, [[[50, 50], [80, 90]], [[120, 120]]], [0, 0, 1], 3);
    expect(e.getInks(0)[0].strokes.length).toBe(2);
    e.deleteInk(0, e.getInks(0)[0].index);
    expect(e.getInks(0).length).toBe(0);
    e.undo();
    expect(e.getInks(0).length).toBe(1);
  });

  it("not ve vurgu çizim sayılmaz", () => {
    const e = open();
    e.addNote(0, 100, 100, "x");
    expect(e.getInks(0).length).toBe(0);
  });
});
