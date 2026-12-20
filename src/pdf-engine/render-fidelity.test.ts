import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine, parseToUnicode } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));

/** Bir bloğun bulunduğu bölgeyi gri tonlu piksel dizisi olarak çizer (kutucuk/yanlış glif görsel olarak yakalanır). */
function render(bytes: Uint8Array, page: number, bbox: number[]): Uint8Array {
  const d = mupdf.Document.openDocument(bytes, "application/pdf");
  const pm = d.loadPage(page).toPixmap(mupdf.Matrix.scale(3, 3), mupdf.ColorSpace.DeviceGray, false, true);
  const W = pm.getWidth(), px = pm.getPixels();
  const [x0, y0, x1, y1] = bbox.map((v) => Math.floor(v * 3));
  const out: number[] = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) out.push(px[y * W + x]);
  return Uint8Array.from(out);
}
const meanDiff = (a: Uint8Array, b: Uint8Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - b[i]); return s / a.length; };

/** Aynı metni "düzenleyip" yeniden yazınca görünüm özgün sayfaya çok yakın kalmalı (Türkçe harfler kutucuğa dönüşmemeli). */
async function identityEdit(file: string, needle: string, page = 0) {
  const e = new PdfEngine(loader);
  const bytes = new Uint8Array(fs.readFileSync(file));
  e.open(bytes);
  const block = e.getTextBlocks(page).find((b) => b.lines.some((l) => l.text.includes(needle)))!;
  expect(block).toBeTruthy();
  const text = block.lines.map((l) => l.text).join("\n");
  const box = block.lines[0].bbox; // ilk satır: satır aralığı farkı karşılaştırmayı bozmasın
  const before = render(bytes, page, box);
  const res = await e.editBlock(page, block, text, e.styleOf(block.lines[0]));
  const after = render(e.save(), page, box);
  return { res, diff: meanDiff(before, after) };
}

describe("Türkçe karakterler düzenlemede bozulmaz (görsel doğrulama)", () => {
  it("subset-tr.pdf: Ödeme günü", async () => {
    const { diff } = await identityEdit("tests/fixtures/subset-tr.pdf", "Sayın Müdürlüğe");
    expect(diff).toBeLessThan(12);
  });
  const real = "tests/private/extra/satis_terminolojisi_sozlugu.pdf";
  it.skipIf(!fs.existsSync(real))("gerçek belge (Poppins, ToUnicode'lu basit TrueType): Bu Sözlük Hakkında", async () => {
    const { res, diff } = await identityEdit(real, "Bu Sözlük Hakkında", 1);
    expect(res.fontFallback).toBe(false);
    expect(diff).toBeLessThan(12);
  });
  it.skipIf(!fs.existsSync(real))("gerçek belge: sonuna harf eklenince de ö ü ı kutucuk olmaz", async () => {
    const e = new PdfEngine(loader);
    const bytes = new Uint8Array(fs.readFileSync(real));
    e.open(bytes);
    const block = e.getTextBlocks(1).find((b) => b.lines.some((l) => l.text.includes("Bu Sözlük Hakkında")))!;
    const base = await (async () => { const e2 = new PdfEngine(loader); e2.open(bytes); const r = await e2.editBlock(1, block, "Bu Sözlük Hakkında", e2.styleOf(block.lines[0])); void r; return render(e2.save(), 1, [block.bbox[0], block.bbox[1], block.bbox[0] + 150, block.bbox[3]]); })();
    await e.editBlock(1, block, "Bu Sözlük Hakkındaaaaa", e.styleOf(block.lines[0]));
    const longer = render(e.save(), 1, [block.bbox[0], block.bbox[1], block.bbox[0] + 150, block.bbox[3]]);
    expect(meanDiff(base, longer)).toBeLessThan(12); // ilk 150 pt aynı: ö/ü/ı bozulmadı
    const re = new PdfEngine(loader);
    re.open(e.save());
    expect(re.pageText(1)).toContain("Bu Sözlük Hakkındaaaaa"); // yeniden açınca/aranınca da doğru metin
  });
});

describe("parseToUnicode", () => {
  it("bfchar ve bfrange", () => {
    const m = parseToUnicode("beginbfchar\n<01> <00F6>\n<02> <0131>\nendbfchar\nbeginbfrange\n<10> <12> <0041>\nendbfrange\nbeginbfrange\n<20> <21> [<0062> <0063>]\nendbfrange");
    expect(m.get("ö")).toBe(1); expect(m.get("ı")).toBe(2);
    expect(m.get("A")).toBe(0x10); expect(m.get("C")).toBe(0x12);
    expect(m.get("b")).toBe(0x20); expect(m.get("c")).toBe(0x21);
  });
  it("çok karakterli (ligatür) eşleşmeleri atlar", () => expect(parseToUnicode("beginbfchar\n<05> <00660069>\nendbfchar").size).toBe(0));
});
