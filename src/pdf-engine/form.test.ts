import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = (f = "form.pdf") => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync(`tests/fixtures/${f}`)));
  return e;
};
const values = (e: PdfEngine) => e.getFormFields(0).map((f) => (f.kind === "checkbox" || f.kind === "radio" ? f.checked : f.value));

describe("form v2", () => {
  it("özet: alan sayısı, XFA yok", () => {
    const i = open().getFormInfo();
    expect(i.fields).toBeGreaterThan(2);
    expect(i.xfa).toBe(false);
    expect(open("standard14.pdf").getFormInfo()).toEqual({ fields: 0, signatures: 0, xfa: false });
  });
  it("temizle: tüm alanlar boşalır, geri alınır", () => {
    const e = open();
    const f = e.getFormFields(0);
    const t = f.find((x) => x.kind === "text" && !x.readOnly)!;
    e.setFormValue(0, t.index, "Şişli İĞ");
    const c = f.find((x) => x.kind === "checkbox" && !x.readOnly);
    if (c) e.setFormValue(0, c.index, true);
    const before = values(e);
    expect(e.clearForm()).toBeGreaterThan(0);
    const after = e.getFormFields(0);
    expect(after.filter((x) => x.kind === "text").every((x) => x.value === "")).toBe(true);
    expect(after.filter((x) => x.kind === "checkbox").every((x) => !x.checked)).toBe(true);
    e.undo();
    expect(values(e)).toEqual(before);
  });
  it("düzleştir: alanlar kalkar, görünüm sayfada kalır, geri alınır", () => {
    const e = open();
    const t = e.getFormFields(0).find((x) => x.kind === "text" && !x.readOnly)!;
    e.setFormValue(0, t.index, "Düzleşti");
    e.flattenForm();
    expect(e.getFormFields(0)).toHaveLength(0);
    expect(e.getFormInfo().fields).toBe(0);
    expect(e.search("Düzleşti").length + e.pageText(0).split("Düzleşti").length - 1).toBeGreaterThan(0);
    e.undo();
    expect(e.getFormFields(0).length).toBeGreaterThan(0);
  });
  it("✓ ve ✗ işaretleri standart Ink yorumu olarak eklenir", () => {
    const e = open("standard14.pdf");
    e.setAuthor("Sıddık Abi");
    e.addCheckMark(0, "check", 100, 100);
    e.addCheckMark(0, "cross", 140, 100);
    const c = e.listPageComments(0);
    expect(c.filter((x) => x.type === "Ink")).toHaveLength(2);
    e.undo();
    expect(e.listPageComments(0)).toHaveLength(1);
  });
  it("XFA içeren form algılanır", () => {
    const d = mupdf.PDFDocument.openDocument(new Uint8Array(fs.readFileSync("tests/fixtures/form.pdf")), "application/pdf") as mupdf.PDFDocument;
    d.getTrailer().get("Root").get("AcroForm").put("XFA", d.newString("x"));
    const e = new PdfEngine(loader);
    e.open(d.saveToBuffer("").asUint8Array());
    expect(e.getFormInfo().xfa).toBe(true);
  });
});
