import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));

/** Yarı saydam (alfa kanallı) küçük PNG. */
function alphaPng(): Uint8Array {
  const px = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, [0, 0, 16, 16], true);
  const d = px.getPixels();
  for (let i = 0; i < d.length; i += 4) { d[i] = 20; d[i + 1] = 160; d[i + 2] = 60; d[i + 3] = (i / 4) % 2 ? 255 : 90; }
  return px.asPNG().slice();
}

describe("saydam görseli taşıma", () => {
  it("taşınan görsel yumuşak maskesini korur (arkasında gri kutu oluşmaz)", () => {
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
    e.addImage(0, alphaPng(), 100, 100, 80);
    e.transformImage(0, e.getImages(0).length - 1, [1, 0, 0, 1, 40, 30]);
    const doc = mupdf.Document.openDocument(e.save(), "application/pdf") as mupdf.PDFDocument;
    const xo = doc.loadPage(0).getObject().get("Resources").get("XObject");
    let withMask = 0, images = 0;
    xo.forEach((v: mupdf.PDFObject) => {
      const o = v.resolve();
      if (o.get("Subtype").isName() && o.get("Subtype").asName() === "Image") { images++; if (!o.get("SMask").isNull()) withMask++; }
    });
    expect(images).toBeGreaterThan(0);
    expect(withMask).toBe(images);
    expect(e.getImages(0).length).toBe(1);
  });
});
