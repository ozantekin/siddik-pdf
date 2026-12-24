/** Kullanıcı belgelerinde bulunan hataların sentetik (kişisel veri içermeyen) yeniden üretimleri. */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));

/** 400×300 sayfa; `content` PDF uzayında (y yukarı). `fonts`: Helvetica'ya bağlanan kaynak adları. */
function pdf(content: string, fonts: string[] = ["F1"]): Uint8Array {
  const d = new mupdf.PDFDocument();
  const helv = d.addSimpleFont(new mupdf.Font("Helvetica"), "Latin");
  const fontDict = d.newDictionary();
  for (const n of fonts) fontDict.put(n, helv);
  const res = d.newDictionary();
  res.put("Font", fontDict);
  d.insertPage(-1, d.addPage([0, 0, 400, 300], 0, res, content));
  return d.saveToBuffer("").asUint8Array().slice();
}
const open = (b: Uint8Array) => {
  const e = new PdfEngine(loader);
  e.open(b);
  return e;
};
const texts = (e: PdfEngine) => e.getTextBlocks(0).map((b) => b.lines.map((l) => l.text).join("\n"));
const find = (e: PdfEngine, t: string) => e.getTextBlocks(0).find((b) => b.lines.some((l) => l.text.includes(t)))!;
const replace = (e: PdfEngine, needle: string, next: string) => {
  const b = find(e, needle);
  return e.editBlock(0, b, next, e.styleOf(b.lines[0]));
};
const text = (s: string, x: number, y: number, size = 12, font = "F1") => `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${s}) Tj ET\n`;
/** Sayfanın üstüne çapraz çizilen büyük filigran. */
const WATERMARK = "q 0.8 0.6 -0.6 0.8 0 0 cm BT /F1 48 Tf 1 0 0 1 90 20 Tm 0.7 g (FILIGRAN) Tj ET Q\n";

describe("kullanıcı belgelerinden regresyonlar", () => {
  it("çapraz filigran düzenleme kutusu olmaz", () => {
    const e = open(pdf(text("Hucre metni", 150, 150) + WATERMARK));
    expect(texts(e)).toEqual(["Hucre metni"]);
  });

  it("filigranın altındaki yazı düzenlenince filigran harfleri durur", async () => {
    const e = open(pdf(text("Hucre metni burada uzun", 120, 150) + WATERMARK));
    await replace(e, "Hucre", "Yeni");
    expect(e.pageText(0)).toContain("FILIGRAN");
    expect(e.pageText(0)).toContain("Yeni");
    expect(e.pageText(0)).not.toContain("Hucre");
  });

  it("belge dönüşümü açık bıraksa da eklenen metin tıklanan yere gelir", async () => {
    const e = open(pdf("1 0 0 -1 0 300 cm\n" + "BT /F1 12 Tf 1 0 0 -1 20 40 Tm (Ust yazi) Tj ET\n"));
    await e.addTextBox(0, 100, 80, 200, "EKLENEN", { fontKey: "sans", size: 12, color: [0, 0, 0], bold: false, italic: false, align: "left", lineHeight: 1.2 });
    const b = find(e, "EKLENEN");
    expect(b).toBeTruthy(); // ters/aynalı olsaydı kilitli ya da yanlış yerde olurdu
    expect(Math.abs(b.bbox[0] - 100)).toBeLessThan(3);
    expect(Math.abs(b.lines[0].y - 80)).toBeLessThan(3);
    expect(b.locked).toBeFalsy();
  });

  it("sıkışık satırlarda birini düzenlemek komşusunu silmez", async () => {
    const e = open(pdf(text("Ust satir", 50, 160, 10) + text("Orta satir", 50, 151.5, 10) + text("Alt satir", 50, 143, 10)));
    const b = e.getTextBlocks(0).flatMap((x) => x.lines).find((l) => l.text === "Orta satir")!;
    await e.editBlock(0, { id: "0:x", bbox: b.bbox, lines: [b] }, "Degisti", e.styleOf(b));
    for (const t of ["Ust satir", "Degisti", "Alt satir"]) expect(e.pageText(0)).toContain(t);
  });

  it("tek satır vurgusu başka yazılara ve filigrana taşmaz", () => {
    // Akış sırası görsel sırayla aynı değil: hedef satır önce, araya alttaki satırlar, en sonda filigran.
    const e = open(pdf(text("Hedef satir", 50, 200) + text("Alttaki yazi", 250, 60) + text("Baska yazi", 50, 100) + WATERMARK));
    const b = find(e, "Hedef").bbox;
    const y = (b[1] + b[3]) / 2;
    expect(e.addMarkup(0, "Highlight", [b[0] + 1, y], [b[2] - 1, y], [1, 1, 0])).toBe(1);
    const bounds = new mupdf.PDFDocument(e.save()).loadPage(0).getAnnotations()[0].getBounds();
    expect(bounds[1]).toBeGreaterThan(b[1] - 6);
    expect(bounds[3]).toBeLessThan(b[3] + 6);
    expect(bounds[2]).toBeLessThan(b[2] + 6);
  });

  it("aynı görsel satırdaki parçalar tek satır sayılır", () => {
    // Üretici parçaları soldan sağa çizmeyebilir: sağdaki önce gelir, ardından alt satır.
    const e = open(pdf(text("alan", 92, 150) + text("Toplam", 50, 150) + text("ikinci satir", 50, 136)));
    const b = find(e, "Toplam");
    expect(b.lines.map((l) => l.text)).toEqual(["Toplam alan", "ikinci satir"]);
  });

  it("belgede var olan kaynak adı yeniden kullanılmaz (kaydedip yeniden düzenleme)", async () => {
    // Daha önce uygulamayla kaydedilmiş belgeler FSd<n> adlı yazı tipleri taşır.
    const names = Array.from({ length: 80 }, (_, i) => `FSd${i}`);
    const e = open(pdf(names.map((n, i) => text(`Eski ${i}`, 20 + (i % 8) * 46, 280 - Math.floor(i / 8) * 20, 8, n)).join("") + text("Duzenlenecek", 50, 30), [...names, "F1"]));
    await replace(e, "Duzenlenecek", "Sonuc çğış");
    const again = open(e.save());
    for (let i = 0; i < 80; i++) expect(again.pageText(0)).toContain(`Eski ${i}`);
    const fonts = new mupdf.PDFDocument(again.save()).loadPage(0).getObject().get("Resources").get("Font");
    for (const n of names) expect(fonts.get(n).resolve().get("BaseFont").asName()).toBe("Helvetica");
  });
});
