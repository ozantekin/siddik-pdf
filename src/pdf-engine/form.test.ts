import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/form.pdf")));
  return e;
};
const idx = (e: PdfEngine, name: string, nth = 0) => e.getFormFields(0).filter((f) => f.name === name)[nth].index;

describe("form doldurma", () => {
  it("alanları listeler", () => {
    const f = open().getFormFields(0);
    expect(f.map((x) => x.kind)).toEqual(["text", "text", "checkbox", "radio", "radio", "combo"]);
    expect(f[1].multiline).toBe(true);
    expect(f[5].options).toContain("Ankara");
  });

  it("Türkçe metin yazar, kaydedince ve yeniden açınca korur, görünür", () => {
    const e = open();
    e.setFormValue(0, idx(e, "adsoyad"), "Çağrı Şükrü İğdır");
    e.setFormValue(0, idx(e, "adres"), "Gül Sk. No:5\nÜsküdar / İstanbul");
    e.setFormValue(0, idx(e, "onay"), true);
    e.setFormValue(0, idx(e, "cins", 1), true);
    e.setFormValue(0, idx(e, "sehir"), "Ankara");
    const out = e.save();
    const re = new PdfEngine(loader);
    re.open(out);
    const v = Object.fromEntries(re.getFormFields(0).map((f) => [f.name + (f.kind === "radio" ? f.rect[0] : ""), f]));
    expect(v["adsoyad"].value).toBe("Çağrı Şükrü İğdır");
    expect(v["adres"].value).toContain("Üsküdar");
    expect(v["onay"].checked).toBe(true);
    expect(re.getFormFields(0).filter((f) => f.kind === "radio").map((f) => f.checked)).toEqual([false, true]);
    expect(v["sehir"].value).toBe("Ankara");
    // alan görünümü çizilmiş mi: ad alanı bölgesi tamamen beyaz değil
    const pix = mupdf.Document.openDocument(out, "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.identity, mupdf.ColorSpace.DeviceRGB, false, true);
    const px = pix.getPixels(), st = pix.getStride(), n = pix.getNumberOfComponents();
    let dark = 0;
    for (let y = 111; y < 125; y++) for (let x = 164; x < 300; x++) if (px[y * st + x * n] < 100) dark++;
    expect(dark).toBeGreaterThan(30);
  });

  it("geri al; radyo grubunda tek seçim", () => {
    const e = open();
    e.setFormValue(0, idx(e, "cins", 0), true);
    e.setFormValue(0, idx(e, "cins", 1), true);
    expect(e.getFormFields(0).filter((f) => f.kind === "radio").map((f) => f.checked)).toEqual([false, true]);
    e.undo();
    expect(e.getFormFields(0).filter((f) => f.kind === "radio").map((f) => f.checked)).toEqual([true, false]);
  });
});
