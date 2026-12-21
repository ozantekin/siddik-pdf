import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = (f = "standard14.pdf") => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync(`tests/fixtures/${f}`)));
  return e;
};
const reopen = (e: PdfEngine) => {
  const e2 = new PdfEngine(loader);
  e2.open(e.save());
  return e2;
};
const HF = { header: ["", "", ""], footer: ["", "", ""], size: 10, color: [0, 0, 0], start: 1, skipFirst: false, fileName: "rapor.pdf", date: "21.12.2026" } as never;

describe("filigran ve üst/alt bilgi v2", () => {
  it("üst/alt bilgi değişkenleri çözülür; Türkçe karakterler korunur", async () => {
    const e = open("two-columns.pdf");
    const total = e.pageCount();
    await e.addHeaderFooter([0], { ...(HF as object), header: ["{dosyaadı}", "ŞİŞLİ", "{tarih}"], footer: ["", "Sayfa {sayfa} / {toplam}", ""] } as never);
    const t = e.pageText(0);
    expect(t).toContain("rapor.pdf");
    expect(t).toContain("ŞİŞLİ");
    expect(t).toContain("21.12.2026");
    expect(t).toContain(`Sayfa 1 / ${total}`);
  });
  it("ilk sayfa atlanır, başlangıç numarası uygulanır", async () => {
    const e = open("big-300.pdf");
    await e.addHeaderFooter([0, 1], { ...(HF as object), footer: ["", "No {sayfa}", ""], skipFirst: true, start: 5 } as never);
    expect(e.pageText(0)).not.toContain("No 5");
    expect(e.pageText(1)).toContain("No 6");
  });
  it("görsel filigran eklenir, kaydedilip açılınca sayılır; kaldırılınca sayfa özgün hale döner", () => {
    const e = open();
    const before = e.pageText(0);
    e.addImageWatermark([0], new Uint8Array(fs.readFileSync("tests/fixtures/sig.png")), { scale: 0.4, opacity: 0.3, angle: 30, layer: "back" });
    expect(e.countStamps()).toEqual({ wm: 1, hf: 0 });
    const e2 = reopen(e);
    expect(e2.countStamps().wm).toBe(1);
    expect(e2.removeStamps("wm")).toBe(1);
    expect(e2.countStamps()).toEqual({ wm: 0, hf: 0 });
    expect(e2.pageText(0)).toBe(before);
    e2.undo();
    expect(e2.countStamps().wm).toBe(1);
  });
  it("metin filigranı arkaya konabilir; filigran ve üst bilgi ayrı ayrı kaldırılır", async () => {
    const e = open();
    await e.addWatermark([0], { text: "TASLAK", size: 60, color: [0.5, 0.5, 0.5], opacity: 0.2, angle: 45, layer: "back" });
    await e.addHeaderFooter([0], { ...(HF as object), footer: ["", "{sayfa}", ""] } as never);
    expect(e.countStamps()).toEqual({ wm: 1, hf: 1 });
    expect(e.removeStamps("hf")).toBe(1);
    expect(e.countStamps()).toEqual({ wm: 1, hf: 0 });
    expect(e.removeStamps("all")).toBe(1);
    expect(e.removeStamps("all")).toBe(0);
  });
  it("isteğe bağlı içerik grubu (katman) oluşturulur", () => {
    const e = open();
    e.addImageWatermark([0], new Uint8Array(fs.readFileSync("tests/fixtures/sig.png")), { scale: 0.3, opacity: 0.5, angle: 0, layer: "front" });
    const e2 = reopen(e);
    const txt = new TextDecoder("latin1").decode(e2.save());
    expect(txt).toContain("OCProperties");
  });
  it("bozuk görsel anlaşılır hata verir ve belgeyi değiştirmez", () => {
    const e = open();
    expect(() => e.addImageWatermark([0], new Uint8Array([1, 2, 3]), { scale: 0.3, opacity: 0.5, angle: 0, layer: "front" })).toThrow();
    expect(e.countStamps()).toEqual({ wm: 0, hf: 0 });
  });
});
