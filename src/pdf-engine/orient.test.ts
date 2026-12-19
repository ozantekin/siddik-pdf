import { expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));

/** Görselin sol üst ve sol alt köşesine yakın piksel renkleri (yön kontrolü). */
function probe(e: PdfEngine) {
  const b = e.getImages(0)[0].bbox;
  const pix = mupdf.Document.openDocument(e.save(), "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
  const data = pix.getPixels();
  const px = (x: number, y: number) => {
    const o = Math.round(y) * pix.getStride() + Math.round(x) * pix.getNumberOfComponents();
    return [data[o], data[o + 1], data[o + 2]];
  };
  return { top: px(b[0] + 4, b[1] + 4), bottom: px(b[0] + 4, b[3] - 4) };
}

it("tek taşıma görselin yönünü bozmaz (üst mavi, alt yeşil)", () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/with-image.pdf")));
  const orig = probe(e);
  expect(orig.top[1]).toBeLessThan(orig.bottom[1]);
  e.transformImage(0, 0, [1, 0, 0, 1, 60, 40]);
  const after = probe(e);
  expect(after.top[1]).toBeLessThan(after.bottom[1]);
  e.transformImage(0, 0, [1.3, 0, 0, 1.3, 0, 0]);
  const again = probe(e);
  expect(again.top[1]).toBeLessThan(again.bottom[1]);
});

it("eklenen görsel de dik durur", () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
  e.addImage(0, new Uint8Array(fs.readFileSync("tests/fixtures/logo.png")), 100, 300, 200);
  const p = probe(e);
  expect(p.top[1]).toBeLessThan(p.bottom[1]);
});

it("90° sağa döndürünce sol üst renk sağ üste gider", () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/with-image.pdf")));
  const b = e.getImages(0)[0].bbox;
  const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2;
  e.transformImage(0, 0, [0, 1, -1, 0, cx + cy, cy - cx]);
  const nb = e.getImages(0)[0].bbox;
  const pix = mupdf.Document.openDocument(e.save(), "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
  const d = pix.getPixels();
  const at = (x: number, y: number) => { const o = Math.round(y) * pix.getStride() + Math.round(x) * 3; return [d[o], d[o + 1], d[o + 2]]; };
  const topRight = at(nb[2] - 4, nb[1] + 4); // özgün sol-üst: mavi (R düşük, G ~0)
  expect(topRight[0]).toBeLessThan(80);
  expect(topRight[1]).toBeLessThan(40);
});
