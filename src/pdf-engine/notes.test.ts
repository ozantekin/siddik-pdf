import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = (n = "subset-tr.pdf") => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`)));
  return e;
};

describe("yapışkan not", () => {
  it("Türkçe not ekler, kaydedince korur, simgesi çizilir", () => {
    const e = open();
    e.addNote(0, 400, 300, "Şükrü'ye sor: İğdır ödemesi çağrıldı mı?");
    const n = e.getNotes(0);
    expect(n.length).toBe(1);
    expect(n[0].text).toBe("Şükrü'ye sor: İğdır ödemesi çağrıldı mı?");
    expect(n[0].rect[0]).toBeCloseTo(400, 0);
    expect(n[0].rect[1]).toBeCloseTo(300, 0);
    const out = e.save();
    const re = open();
    re.open(out);
    expect(re.getNotes(0)[0].text).toContain("İğdır");
    // simge alanında sarı iz
    const pix = mupdf.Document.openDocument(out, "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
    const o = 311 * pix.getStride() + 411 * 3;
    const px = pix.getPixels();
    expect(px[o + 2]).toBeLessThan(200);
  });

  it("düzenle, taşı, sil, geri al", () => {
    const e = open();
    e.addNote(0, 100, 100, "ilk");
    const i = e.getNotes(0)[0].index;
    expect(e.setNoteText(0, i, "ikinci ç")).toBe(true);
    expect(e.getNotes(0)[0].text).toBe("ikinci ç");
    e.moveNote(0, i, 200, 250);
    expect(e.getNotes(0)[0].rect[0]).toBeCloseTo(200, 0);
    e.deleteNote(0, i);
    expect(e.getNotes(0).length).toBe(0);
    e.undo();
    expect(e.getNotes(0).length).toBe(1);
    e.undo();
    e.undo();
    expect(e.getNotes(0)[0].text).toBe("ilk");
  });

  it("döndürülmüş sayfada not hâlâ listelenir ve yakın konumda kalır; vurgu not sayılmaz", () => {
    const e = open();
    const l = e.getTextBlocks(0)[0].lines[0];
    e.addMarkup(0, "Highlight", [l.bbox[0] + 1, (l.bbox[1] + l.bbox[3]) / 2], [l.bbox[2] - 1, (l.bbox[1] + l.bbox[3]) / 2], [1, 1, 0]);
    expect(e.getNotes(0).length).toBe(0);
    e.rotatePages([0], 90);
    e.addNote(0, 50, 60, "x");
    const r = e.getNotes(0)[0].rect;
    expect(Math.abs(r[0] - 50)).toBeLessThan(25);
    expect(Math.abs(r[1] - 60)).toBeLessThan(25);
  });
});
