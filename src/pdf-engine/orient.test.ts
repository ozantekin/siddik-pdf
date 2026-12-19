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

it("taşıma ve boyutlandırma görselin yönünü bozmaz", () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/with-image.pdf")));
  const orig = probe(e);
  expect(orig.top[2]).toBeGreaterThan(orig.top[1]); // üst: mavi baskın (G küçük)
  e.transformImage(0, 0, [1, 0, 0, 1, 60, 40]);
  const b = e.getImages(0)[0].bbox;
  e.transformImage(0, 0, [1.3, 0, 0, 1.3, b[0] * -0.3, b[1] * -0.3]);
  const after = probe(e);
  expect(after.top[1]).toBeLessThan(after.bottom[1]); // üstte G düşük, altta yüksek: yön korunmuş
});
