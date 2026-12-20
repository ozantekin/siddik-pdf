import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "../src/pdf-engine/engine";

// Platformlar arası gidiş-dönüş: bir platformda düzenlenip kaydedilen PDF diğerinde açılıp düzenlenebilmeli.
// tests/fixtures/roundtrip-<platform>.pdf dosyaları o platformda üretilmiş örneklerdir (üretim: ROUNDTRIP_WRITE=<ad>).
// CI'da her iki işletim sistemi, depodaki diğer platformun dosyasını açıp düzenler.
const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const MARK1 = "Mac düzenledi: çğıİöşü ÇĞIİÖŞÜ";
const MARK2 = "Windows düzenledi: şŞıİğĞ";

async function editFirst(data: Uint8Array, needle: string, text: string) {
  const e = new PdfEngine(loader);
  e.open(data);
  const b = e.getTextBlocks(0).find((x) => x.lines.some((l) => l.text.includes(needle)))!;
  expect(b).toBeTruthy();
  await e.editBlock(0, b, text, e.styleOf(b.lines[0]));
  return e.save();
}

describe("platformlar arası gidiş-dönüş", () => {
  const src = new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf"));

  it("kaydedilen dosya makineye özgü iz taşımaz ve yeniden açılıp düzenlenir", async () => {
    const out1 = await editFirst(src, "Ödeme günü", MARK1);
    const s = Buffer.from(out1).toString("latin1");
    expect(s.startsWith("%PDF-")).toBe(true);
    expect(s).not.toMatch(/\/Users\/|[A-Z]:\\\\|\/home\//); // yerel yol sızıntısı yok
    const re = new PdfEngine(loader);
    re.open(out1);
    expect(re.pageText(0)).toContain(MARK1);
    const out2 = await editFirst(out1, MARK1, MARK2); // ikinci tur: kendi düzenlemesini yeniden düzenler
    const re2 = new PdfEngine(loader);
    re2.open(out2);
    expect(re2.pageText(0)).toContain(MARK2);
    expect(re2.pageText(0)).not.toContain(MARK1);
    const w = process.env.ROUNDTRIP_WRITE;
    if (w) fs.writeFileSync(`tests/fixtures/roundtrip-${w}.pdf`, out1);
  });

  for (const other of ["mac", "windows"]) {
    const f = `tests/fixtures/roundtrip-${other}.pdf`;
    it.skipIf(!fs.existsSync(f))(`${other} üretimi dosya bu platformda açılır ve düzenlenir`, async () => {
      const data = new Uint8Array(fs.readFileSync(f));
      const re = new PdfEngine(loader);
      re.open(data);
      expect(re.pageText(0)).toContain(MARK1);
      const out = await editFirst(data, MARK1, MARK2);
      const re2 = new PdfEngine(loader);
      re2.open(out);
      expect(re2.pageText(0)).toContain(MARK2);
    });
  }
});
