import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const fresh = () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
  return e;
};

describe("parola koruması", () => {
  it("parolayla kaydeder (AES-256), parolasız açılamaz, doğru parolayla açılır", () => {
    const e = fresh();
    e.setPassword("Çağrı Şükrü 1");
    const out = e.save();
    expect(mupdf.Document.openDocument(out, "application/pdf").needsPassword()).toBe(true);
    const re = new PdfEngine(loader);
    expect(() => re.open(out)).toThrowError(expect.objectContaining({ code: "PASSWORD" }));
    expect(() => re.open(out, "yanlış")).toThrowError(expect.objectContaining({ code: "PASSWORD" }));
    re.open(out, "Çağrı Şükrü 1");
    expect(re.pageText(0)).toContain("Ödeme günü");
    expect(re.isProtected()).toBe(true);
    // metin içerik ham baytlarda düz görünmemeli
    expect(Buffer.from(out).includes(Buffer.from("Ödeme"))).toBe(false);
  });

  it("parolalı belge düzenlenir, geri al çalışır, kaydedince korumalı kalır", async () => {
    const e = fresh();
    e.setPassword("gizli123");
    const re = new PdfEngine(loader);
    re.open(e.save(), "gizli123");
    await re.addWatermark([0], { text: "TASLAK", size: 50, color: [1, 0, 0], opacity: 0.3, angle: 30 });
    expect(re.pageText(0)).toContain("TASLAK");
    re.undo();
    expect(re.pageText(0)).not.toContain("TASLAK");
    await re.addWatermark([0], { text: "TASLAK", size: 50, color: [1, 0, 0], opacity: 0.3, angle: 30 });
    const out = re.save();
    expect(mupdf.Document.openDocument(out, "application/pdf").needsPassword()).toBe(true);
    const again = new PdfEngine(loader);
    again.open(out, "gizli123");
    expect(again.pageText(0)).toContain("TASLAK");
  });

  it("korumayı kaldırır; geçersiz parolayı reddeder", () => {
    const e = fresh();
    e.setPassword("abc123");
    const re = new PdfEngine(loader);
    re.open(e.save(), "abc123");
    re.setPassword(null);
    expect(mupdf.Document.openDocument(re.save(), "application/pdf").needsPassword()).toBe(false);
    expect(() => re.setPassword("a,b")).toThrow();
    expect(() => re.setPassword("")).toThrow();
  });
});
