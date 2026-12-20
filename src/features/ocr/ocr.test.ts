import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "../../pdf-engine/engine";
import { runOcr } from "./ocr";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const paths = { langPath: "public/ocr/lang" };

/** Metin içeren sayfanın resmi (taranmış sayfa gibi). */
function pagePng(): Uint8Array {
  const src = mupdf.Document.openDocument(fs.readFileSync("tests/fixtures/subset-tr.pdf"), "application/pdf");
  return src.loadPage(0).toPixmap(mupdf.Matrix.scale(3, 3), mupdf.ColorSpace.DeviceRGB, false, true).asPNG().slice();
}

describe("OCR", { timeout: 180000 }, () => {
  it("taranmış sayfadan Türkçe metni tanır ve görünmez katman olarak yazar", async () => {
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
    // taranmış belge: orijinal sayfanın resmi boş bir sayfaya konur
    const png = pagePng();
    e.insertBlankPage(1, 595.28, 841.89);
    await e.addImage(1, png, 0, 0, 595.28);
    e.deletePages([0]);
    expect(e.pageText(0).trim()).toBe("");
    const res = await runOcr({ renderPage: (i, s) => e.renderPage(i, s) }, [0], paths);
    const text = res[0].words.map((w) => w.text).join(" ");
    expect(text).toContain("Ödeme");
    expect(text).toMatch(/günü/);
    expect(text).toMatch(/Müdürlüğe/);
    const before = e.save();
    const n = await e.addOcrLayer(res);
    expect(n).toBeGreaterThan(8);
    // arama ve metin çıkarma artık çalışır
    expect(e.pageText(0)).toContain("Ödeme");
    const hits = e.search("ödeme");
    expect(hits.length).toBeGreaterThan(0);
    // görünüm değişmedi (görünmez katman): piksel aynı
    const px = (d: Uint8Array) => mupdf.Document.openDocument(d, "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true).getPixels();
    const a = px(before), b = px(e.save());
    let diff = 0;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) diff++;
    expect(diff).toBe(0);
    e.undo();
    expect(e.pageText(0).trim()).toBe("");
  });
});
