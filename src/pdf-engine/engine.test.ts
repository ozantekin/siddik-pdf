import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "./engine";

const fx = (n: string) => new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`));
const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const NEW = "Yeni metin: çğıİöşü ÇĞIİÖŞÜ";

async function edit(name: string, needle: string, text = NEW) {
  const e = new PdfEngine(loader);
  e.open(fx(name));
  const block = e.getTextBlocks(0).find((b) => b.lines.some((l) => l.text.includes(needle)))!;
  expect(block).toBeTruthy();
  const original = block.lines.map((l) => l.text).join("\n");
  const res = await e.editBlock(0, block, text, e.styleOf(block.lines[0]));
  const out = e.save();
  const re = new PdfEngine(loader);
  re.open(out);
  return { e, re, out, original, block, res };
}

describe("PdfEngine", () => {
  for (const [name, needle] of [
    ["subset-tr.pdf", "Ödeme günü"],
    ["standard14.pdf", "Standard fourteen"],
    ["two-columns.pdf", "Sol sütun satır 3"],
  ] as const) {
    it(`blok düzenle + kaydet + yeniden aç: ${name}`, async () => {
      const { re, out, block } = await edit(name, needle);
      const txt = re.pageText(0);
      expect(txt).toContain("Yeni metin: çğıİöşü ÇĞIİÖŞÜ");
      for (const l of block.lines) {
        expect(txt).not.toContain(l.text);
        expect(Buffer.from(out).toString("latin1")).not.toContain(l.text);
      }
    });
  }

  it("uzun metin satır kaydırır ve taştığını bildirir", async () => {
    const long = "Bu çok uzun bir paragraf. ".repeat(20);
    const { res, re } = await edit("subset-tr.pdf", "Ödeme günü", long);
    expect(res.overflow).toBe(true);
    expect(re.pageText(0)).toContain("Bu çok uzun bir paragraf.");
  });

  it("geri al / yinele", async () => {
    const { e, block } = await edit("subset-tr.pdf", "Ödeme günü");
    expect(e.canUndo()).toBe(true);
    e.undo();
    expect(e.pageText(0)).toContain(block.lines[0].text);
    e.redo();
    expect(e.pageText(0)).toContain("Yeni metin");
  });

  it("metin kutusu ekle", async () => {
    const e = new PdfEngine(loader);
    e.open(fx("standard14.pdf"));
    await e.addTextBox(0, 72, 300, 300, "Eklenen kutu: şğüıİ", { fontKey: "sans", size: 12, color: [0, 0, 0], bold: false, italic: false, align: "left", lineHeight: 1.2 });
    const re = new PdfEngine(loader);
    re.open(e.save());
    expect(re.pageText(0)).toContain("Eklenen kutu: şğüıİ");
  });

  it("arama Türkçe harf duyarsız", async () => {
    const e = new PdfEngine(loader);
    e.open(fx("subset-tr.pdf"));
    expect(e.search("İSTANBUL").length).toBe(0 + e.search("istanbul").length); // İ↔i
    expect(e.search("ığdır").length).toBe(1);
    expect(e.search("IĞDIR").length).toBe(1); // I↔ı
    expect(e.search("ıĞDİR").length).toBe(0); // İ≠ı
  });

  it("görsel/çizgi korunur: sayfa render edilir", async () => {
    const { e } = await edit("subset-tr.pdf", "Ödeme günü");
    expect(e.renderPage(0, 1).length).toBeGreaterThan(1000);
  });
});

describe("orijinal font", () => {
  it("metin yalnızca orijinalde olan karakterlerden oluşuyorsa orijinal font kullanılır", async () => {
    const e = new PdfEngine(loader);
    e.open(fx("subset-tr.pdf"));
    const block = e.getTextBlocks(0).find((b) => b.lines.some((l) => l.text.includes("Ödeme")))!;
    const same = block.lines.map((l) => l.text).join(" ").split(" ").reverse().join(" ");
    const r = await e.editBlock(0, block, same, e.styleOf(block.lines[0]));
    expect(r.fontFallback).toBe(false);
    const e2 = new PdfEngine(loader);
    e2.open(fx("subset-tr.pdf"));
    const b2 = e2.getTextBlocks(0).find((b) => b.lines.some((l) => l.text.includes("Ödeme")))!;
    const r2 = await e2.editBlock(0, b2, "QWXZ yeni harfler", e2.styleOf(b2.lines[0]));
    expect(r2.fontFallback).toBe(true);
  });
});
