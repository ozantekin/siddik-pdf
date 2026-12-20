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
const wm = { text: "GİZLİ ÇĞÜ", size: 60, color: [0.8, 0, 0] as [number, number, number], opacity: 0.3, angle: 45 };
const pn = { format: "Sayfa {n} / {N}", position: "bottom-center" as const, size: 10, start: 1, skipFirst: false, color: [0, 0, 0] as [number, number, number] };

describe("filigran ve sayfa numarası", () => {
  it("filigran metni her sayfaya eklenir, aranabilir, geri alınır", async () => {
    const e = open("with-image.pdf");
    await e.addWatermark([0, 1, 2], wm);
    for (const p of [0, 1, 2]) expect(e.pageText(p)).toContain("GİZLİ ÇĞÜ");
    const re = new PdfEngine(loader);
    re.open(e.save());
    expect(re.pageText(1)).toContain("GİZLİ ÇĞÜ");
    e.undo();
    expect(e.pageText(0)).not.toContain("GİZLİ");
  });

  it("filigran saydam: altındaki metin görünür kalır, sayfa ortasında kırmızımsı iz var", async () => {
    const e = open("standard14.pdf");
    await e.addWatermark([0], wm);
    const pix = mupdf.Document.openDocument(e.save(), "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
    const st = pix.getStride(), n = pix.getNumberOfComponents(), px = pix.getPixels();
    let tinted = 0;
    for (let y = 0; y < pix.getHeight(); y += 2) for (let x = 0; x < pix.getWidth(); x += 2) { const o = y * st + x * n; if (px[o] > 200 && px[o + 1] < 235 && px[o + 1] > 150) tinted++; }
    expect(tinted).toBeGreaterThan(100);
    expect(e.pageText(0)).toContain("Standard fourteen");
  });

  it("sayfa numaraları: biçim, başlangıç, ilk sayfayı atla", async () => {
    const e = open("with-image.pdf");
    await e.addPageNumbers([0, 1, 2], { ...pn, start: 5, skipFirst: true });
    expect(e.pageText(0)).not.toContain("Sayfa");
    expect(e.pageText(1)).toContain("Sayfa 6 / 7");
    expect(e.pageText(2)).toContain("Sayfa 7 / 7");
  });

  it("döndürülmüş sayfada da numara okunur yerde", async () => {
    const e = open("with-image.pdf");
    e.rotatePages([0], 90);
    await e.addPageNumbers([0], { ...pn, position: "bottom-right" });
    const page = mupdf.Document.openDocument(e.save(), "application/pdf").loadPage(0);
    const lines: { text: string; x: number; y: number }[] = [];
    page.toStructuredText("").walk({ beginLine: (b) => lines.push({ text: "", x: b[0], y: b[1] }), onChar: (c) => (lines[lines.length - 1].text += c) });
    const b = lines.find((l) => l.text.includes("Sayfa 1"))!;
    const [, , w, h] = page.getBounds();
    expect(b).toBeTruthy();
    expect(b.x).toBeGreaterThan(w * 0.6); // sağda
    expect(b.y).toBeGreaterThan(h * 0.85); // altta
  });
});
