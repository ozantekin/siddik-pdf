import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));

describe("hizalama ve satır aralığı korunumu", () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/justified.pdf")));
  const all = e.getTextBlocks(0);
  const blocks = all.filter((b) => b.lines.length >= 3);
  it("yaslı paragraf tek blok (4 satır) olarak gelir; ortalı/sağa yaslı satırlar güvenlik için ayrı kalır", () => {
    expect(blocks.length).toBe(1);
    expect(blocks[0].lines.length).toBe(4);
    expect(all.length).toBeGreaterThan(1);
  });
  it("iki yana yaslı → justify, 17/11 satır aralığı", () => {
    const st = e.styleOfBlock(blocks[0]);
    expect(st.align).toBe("justify");
    expect(st.lineHeight).toBeCloseTo(17 / 11, 1);
  });
  it("çok satırlı ortalı → center; sağa yaslı → right", () => {
    const two = all.filter((b) => b.lines.length === 2);
    expect(two.map((b) => e.styleOfBlock(b).align)).toEqual(["center", "right"]);
  });
  it("tek satır → sola; 2 satırlı sola yaslı → sola", () => {
    const e2 = new PdfEngine(loader);
    e2.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
    for (const b of e2.getTextBlocks(0)) expect(["left"]).toContain(e2.styleOfBlock(b).align);
  });
  it("aynı metinle yeniden yazınca satır konumları ≤ 1,5 pt oynar (yaslı paragraf)", async () => {
    const b = blocks[0];
    const before = b.lines.map((l) => l.y);
    await e.editBlock(0, b, b.lines.map((l) => l.text).join(" "), e.styleOfBlock(b));
    const after = e.getTextBlocks(0).filter((x) => x.lines.length >= 3)[0].lines.map((l) => l.y);
    expect(after.length).toBe(before.length);
    // Boşluklar gerçek karakter olarak yazılmalı: arama/kopyalama kelimeleri birleştirmemeli.
    expect(e.pageText(0)).toContain("iki yana yaslı olarak dizilmiştir");
    expect(e.search("yaslı olarak").length).toBeGreaterThan(0);
    before.forEach((y, i) => expect(Math.abs(after[i] - y)).toBeLessThan(1.5));
  });
});

import { mergeParagraphs } from "./layout";
import type { TextBlock, TextLine } from "./text-model";
const ln = (x0: number, x1: number, y: number, text: string): TextLine => ({ bbox: [x0, y - 9, x1, y + 3], x: x0, y, text, fontName: "F", size: 11, color: [0, 0, 0], bold: false, italic: false });
const blk = (id: string, l: TextLine): TextBlock => ({ id, lines: [l], bbox: l.bbox });

describe("paragraf birleştirme güvenliği", () => {
  it("yaslı satırlar (aynı sol/sağ, eşit adım) tek paragraf olur", () => {
    const b = [blk("a", ln(70, 500, 100, "bir iki üç dört")), blk("b", ln(70, 500, 117, "beş altı yedi sekiz")), blk("c", ln(70, 500, 134, "dokuz on onbir on iki")), blk("d", ln(70, 300, 151, "son satır kısa"))];
    const m = mergeParagraphs(b);
    expect(m.length).toBe(1);
    expect(m[0].lines.length).toBe(4);
  });
  it("sağ kenarları farklı liste/tablo satırları birleşmez", () => {
    const b = [blk("a", ln(70, 200, 100, "Toplam tutar")), blk("b", ln(70, 320, 117, "Ödeme günü cuma ise")), blk("c", ln(70, 260, 134, "Not: kargo ücretsiz")), blk("d", ln(70, 410, 151, "Teşekkür ederiz tekrar"))];
    expect(mergeParagraphs(b).length).toBe(4);
  });
  it("tek kelimelik eşit genişlikli kod sütunu birleşmez", () => {
    const b = [blk("a", ln(70, 130, 100, "AB-1234")), blk("b", ln(70, 130, 117, "CD-5678")), blk("c", ln(70, 130, 134, "EF-9012")), blk("d", ln(70, 130, 151, "GH-3456"))];
    expect(mergeParagraphs(b).length).toBe(4);
  });
  it("satır aralığı düzensizse (paragraflar arası boşluk) birleşmez", () => {
    const b = [blk("a", ln(70, 500, 100, "bir iki üç dört")), blk("b", ln(70, 500, 117, "beş altı yedi sekiz")), blk("c", ln(70, 500, 160, "dokuz on onbir on iki")), blk("d", ln(70, 500, 177, "yine yeni paragraf"))];
    const m = mergeParagraphs(b);
    expect(m.length).toBe(4); // hiçbiri birleşmez
  });
});

describe("tablo hücreleri", () => {
  const line = (text: string, x0: number, x1: number, y: number, font = "ABCDEE+Calibri") => ({
    bbox: [x0, y - 10, x1, y + 3] as [number, number, number, number],
    x: x0, y, text, fontName: font, size: 12, color: [0, 0, 0] as [number, number, number], bold: false, italic: false,
  });
  it("aynı satırdaki uzak sütunlar ayrı blok olur", async () => {
    const { splitCells } = await import("./layout");
    const block = { id: "0:1", bbox: [10, 0, 300, 15] as [number, number, number, number], lines: [line("0-30", 10, 40, 10), line("57,33", 150, 190, 10), line("28,28", 250, 290, 10)] };
    expect(splitCells(block as never).map((b) => b.lines[0].text)).toEqual(["0-30", "57,33", "28,28"]);
  });
  it("alt alta bitişik satırlar aynı blokta kalır", async () => {
    const { splitCells } = await import("./layout");
    const block = { id: "0:2", bbox: [10, 0, 80, 30] as [number, number, number, number], lines: [line("SOLMA", 20, 60, 10), line("NOKTASI (%)", 10, 80, 24)] };
    expect(splitCells(block as never).length).toBe(1);
  });
  it("her rakamı ayrı yazı tipi alt kümesinde olan yakın parçalar tek satır olur", async () => {
    const { mergeFragments } = await import("./layout");
    const m = mergeFragments([line("0", 120, 128, 20, "QUFVAX+Calibri"), line("9", 128, 136, 20, "RPKSJK+Calibri"), line("36", 136, 151, 20, "AOWBHI+Calibri")] as never);
    expect(m.length).toBe(1);
    expect(m[0].text).toBe("0936");
  });
});
