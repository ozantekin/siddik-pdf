import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { execFileSync, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { PdfEngine } from "../src/pdf-engine/engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const fx = (n: string) => new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`));

/** Belgenin "kaybolmaması gereken" her şeyinin özeti. */
function inventory(bytes: Uint8Array) {
  const doc = mupdf.Document.openDocument(bytes, "application/pdf") as mupdf.PDFDocument;
  const outline: string[] = [];
  const walk = (items: mupdf.OutlineItem[] | null, d = 0) => items?.forEach((o) => { outline.push(`${d}:${o.title}`); walk(o.down ?? null, d + 1); });
  walk(doc.loadOutline());
  const links: string[] = [], annots: string[] = [], widgets: string[] = [];
  for (let i = 0; i < doc.countPages(); i++) {
    const p = doc.loadPage(i) as mupdf.PDFPage;
    for (const l of p.getLinks()) links.push(`${i}:${l.getURI()}`);
    for (const a of p.getAnnotations()) annots.push(`${i}:${a.getType()}:${a.getContents() ?? ""}`);
    for (const w of p.getWidgets()) widgets.push(`${i}:${w.getName()}=${w.getValue()}`);
  }
  const meta = Object.fromEntries(["Title", "Author", "Subject", "Keywords"].map((k) => [k, doc.getMetaData(`info:${k}`)]));
  const files = Object.keys(doc.getEmbeddedFiles()).sort();
  return { pages: doc.countPages(), outline, links, annots: annots.filter((a) => !a.includes(":Widget:")), widgets, meta, files };
}

async function editedRich() {
  const e = new PdfEngine(loader);
  e.open(fx("rich.pdf"));
  const blk = e.getTextBlocks(1).find((b) => b.lines.some((l) => l.text.includes("Ödeme günü")))!;
  await e.editBlock(1, blk, "Düzenlenmiş paragraf: Ödeme günü pazartesi.", e.styleOf(blk.lines[0]));
  return e;
}

describe("hiçbir şey kaybolmasın (yer imi, bağlantı, açıklama, form, meta veri, ek dosya)", () => {
  const before = inventory(fx("rich.pdf"));

  it("fixture beklenen her şeyi içeriyor", () => {
    expect(before.outline.length).toBe(3);
    expect(before.links.length).toBeGreaterThanOrEqual(2);
    expect(before.annots.some((a) => a.includes("Yapışkan not"))).toBe(true);
    expect(before.widgets.length).toBe(2);
    expect(before.meta.Title).toBe("Zengin Deneme Belgesi");
    expect(before.files).toEqual(["ek.txt"]);
  });

  it("metin düzenle → kaydet → yeniden aç: hepsi yerinde, metin değişmiş", async () => {
    const e = await editedRich();
    const out = e.save();
    expect(inventory(out)).toEqual(before);
    const re = new PdfEngine(loader);
    re.open(out);
    expect(re.pageText(1)).toContain("Düzenlenmiş paragraf: Ödeme günü pazartesi.");
  });

  it("sayfa döndürme + boş sayfa ekleme (sona) sonrası da korunur", async () => {
    const e = await editedRich();
    e.rotatePages([0], 90);
    e.insertBlankPage(3);
    const inv = inventory(e.save());
    expect(inv.pages).toBe(4);
    expect({ ...inv, pages: 3 }).toEqual(before);
  });

  it("kaydedilen dosya geçerli: yeniden açılır, tüm sayfalar çizilir", async () => {
    const out = (await editedRich()).save();
    const d = mupdf.Document.openDocument(out, "application/pdf");
    expect((d as mupdf.PDFDocument).wasRepaired()).toBe(false); // onarım gerektirmeyen temiz dosya
    for (let i = 0; i < d.countPages(); i++) d.loadPage(i).toPixmap(mupdf.Matrix.scale(0.5, 0.5), mupdf.ColorSpace.DeviceRGB, false, true);
  });
});

describe("izin bayrakları", () => {
  it("düzenleme yasaklı belge salt okunur açılır ve her değişiklik reddedilir", async () => {
    const e = new PdfEngine(loader);
    const info = e.open(fx("restricted.pdf"));
    expect(info.readOnly).toBe(true);
    expect(info.canPrint).toBe(true);
    const blk = e.getTextBlocks(0)[0];
    await expect(e.editBlock(0, blk, "x", e.styleOf(blk.lines[0]))).rejects.toThrow(/izin vermiyor/);
    expect(() => e.insertBlankPage(1)).toThrow(/izin vermiyor/);
    expect(() => e.rotatePages([0], 90)).toThrow(/izin vermiyor/);
    expect(e.canUndo()).toBe(false); // hiçbir şey geri alma yığınına girmedi
  });
  it("serbest belge düzenlenebilir", () => {
    const e = new PdfEngine(loader);
    const info = e.open(fx("rich.pdf"));
    expect(info.readOnly).toBe(false);
    expect(info.repaired).toBe(false);
  });
});

describe("açılamayan dosyalar", () => {
  const open = (b: Uint8Array) => { try { new PdfEngine(loader).open(b); return null; } catch (e) { return e as { code: string; message: string }; } };
  it("PDF olmayan dosya", () => {
    const err = open(new TextEncoder().encode("Merhaba, ben bir metin dosyasıyım. ".repeat(50)));
    expect(err?.code).toBe("NOT_PDF");
    expect(err?.message).toBe("Bu dosya bir PDF değil.");
  });
  it("boş dosya", () => expect(open(new Uint8Array(0))?.code).toBe("NOT_PDF"));
  it("başlığı doğru ama içi bozuk dosya: açılamadı mesajı (çökme yok)", () => {
    const err = open(new TextEncoder().encode("%PDF-1.7\n1 0 obj\n<< /Garbage true >>\nendobj\n" + "x".repeat(200)));
    expect(err?.code).toBe("UNREADABLE");
    expect(err?.message).toBe("Bu dosya açılamadı; dosya bozuk olabilir.");
  });
  it("sonu kesilmiş dosya: ya onarılarak açılır ya anlaşılır hata verir", () => {
    const full = fx("rich.pdf");
    const cut = full.slice(0, Math.floor(full.length * 0.8));
    const e = new PdfEngine(loader);
    try {
      const info = e.open(cut);
      expect(info.repaired).toBe(true);
    } catch (x) {
      expect(["UNREADABLE", "NOT_PDF"]).toContain((x as { code: string }).code);
    }
  });
  it("xref tablosu bozulmuş dosya onarılarak açılır ve bildirilir", () => {
    const text = Buffer.from(fx("rich.pdf")).toString("latin1").replace(/startxref\n\d+/, "startxref\n99999999");
    const e = new PdfEngine(loader);
    const info = e.open(new Uint8Array(Buffer.from(text, "latin1")));
    expect(info.repaired).toBe(true);
    expect(info.pageCount).toBe(3);
  });
});

describe("sayfa işlemleri sonrası korunum", () => {
  it("çoğalt + sırala + sil: yer imleri/bağlantılar/meta/ek dosya kalır, sayfa sayısı doğru", () => {
    const e = new PdfEngine(loader);
    e.open(fx("rich.pdf"));
    e.duplicatePages([1]);
    expect(e.pageText(2)).toBe(e.pageText(1));
    e.reorderPages([3, 0, 1, 2]);
    e.deletePages([0]);
    const inv = inventory(e.save());
    expect(inv.pages).toBe(3);
    expect(inv.meta).toEqual(before0.meta);
    expect(inv.files).toEqual(["ek.txt"]);
    expect(inv.outline.length).toBeGreaterThan(0);
  });
  it("geri alma çoğaltmayı geri verir", () => {
    const e = new PdfEngine(loader);
    e.open(fx("rich.pdf"));
    e.duplicatePages([0, 1]);
    expect(e.pageCount()).toBe(5);
    e.undo();
    expect(e.pageCount()).toBe(3);
  });
});
const before0 = inventory(fx("rich.pdf"));

// qpdf kuruluysa (CI'da kurulur) kaydedilen dosyanın yapısal olarak sağlam olduğunu doğrular.
const hasQpdf = spawnSync("qpdf", ["--version"]).status === 0;
describe.skipIf(!hasQpdf)("qpdf --check", () => {
  it("düzenlenmiş ve sayfa işlemi görmüş dosyalar geçerli", async () => {
    const e = await editedRich();
    e.duplicatePages([0]);
    e.rotatePages([1], 90);
    const f = path.join(os.tmpdir(), `siddik-qpdf-${process.pid}.pdf`);
    fs.writeFileSync(f, e.save());
    try {
      const out = execFileSync("qpdf", ["--check", f], { encoding: "utf8" });
      expect(out).toMatch(/No syntax or stream encoding errors/);
    } finally { fs.rmSync(f, { force: true }); }
  });
});

describe("böl ve birleştir", () => {
  const eng = () => { const e = new PdfEngine(loader); e.open(fx("rich.pdf")); return e; };
  it("her 2 sayfada böl: 2 parça (2+1 sayfa), metinler korunur", () => {
    const parts = eng().splitEvery(2);
    expect(parts.length).toBe(2);
    const counts = parts.map((p) => mupdf.Document.openDocument(p, "application/pdf").countPages());
    expect(counts).toEqual([2, 1]);
    const last = new PdfEngine(loader); last.open(parts[1]);
    expect(last.pageText(0)).toMatch(/Sonuç sayfas. 3/);
  });
  it("geçersiz N reddedilir", () => {
    expect(() => eng().splitEvery(0)).toThrow(/1 veya daha büyük/);
    expect(() => eng().splitEvery(1.5)).toThrow();
  });
  it("birleştir: sırayı izler, sayfa sayıları toplanır, açık belge değişmez", () => {
    const e = eng();
    const merged = e.mergePdfs([fx("standard14.pdf"), fx("rich.pdf"), fx("form.pdf")]);
    const total = [fx("standard14.pdf"), fx("rich.pdf"), fx("form.pdf")].map((b) => mupdf.Document.openDocument(b, "application/pdf").countPages()).reduce((a, b) => a + b);
    const re = new PdfEngine(loader); re.open(merged);
    expect(re.pageCount()).toBe(total);
    expect(re.pageText(1)).toMatch(/Gir.{1,3} sayfas. 1/); // standard14 tek sayfa → ikinci sayfa rich'in ilki
    expect(e.canUndo()).toBe(false);
    expect(e.pageCount()).toBe(3);
  });
  it("en az iki dosya; bozuk veya parolalı dosya anlaşılır hata verir", () => {
    const e = eng();
    expect(() => e.mergePdfs([fx("rich.pdf")])).toThrow(/en az iki/);
    expect(() => e.mergePdfs([fx("rich.pdf"), new Uint8Array([1, 2, 3])])).toThrow(/2\. dosya geçerli bir PDF değil/);
    const enc = mupdf.Document.openDocument(fx("rich.pdf"), "application/pdf") as mupdf.PDFDocument;
    const locked = enc.saveToBuffer("encrypt=aes-256,user-password=abc,owner-password=abc").asUint8Array().slice();
    expect(() => e.mergePdfs([fx("rich.pdf"), locked])).toThrow(/parola/);
  });
});
