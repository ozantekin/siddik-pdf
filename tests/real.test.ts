import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "../src/pdf-engine/engine";

// Gerçek (özel) PDF'ler git'e girmez: tests/private/*.pdf. Dosya yoksa test atlanır.
const dir = "tests/private";
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".pdf")) : [];
const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));

describe.skipIf(!files.length)("gerçek PDF'ler", () => {
  for (const f of files) {
    it(`${f}: düzenle, kaydet, yeniden aç`, async () => {
      const e = new PdfEngine(loader);
      const info = e.open(new Uint8Array(fs.readFileSync(`${dir}/${f}`)));
      const blocks = e.getTextBlocks(0);
      if (info.readOnly) {
        // Belge sahibi düzenlemeyi yasaklamış: kısıtlamaya saygı gösterilir (aşılmaz).
        await expect(e.editBlock(0, blocks[0], "x", e.styleOf(blocks[0].lines[0]))).rejects.toThrow(/izin vermiyor/);
        return;
      }
      expect(blocks.length).toBeGreaterThan(0);
      const b = blocks.find((x) => x.lines.some((l) => l.text.includes("H E S A P"))) ?? blocks[0];
      const orig = b.lines.map((l) => l.text);
      const res = await e.editBlock(0, b, "GERÇEK TEST: çğıİöşü ÇĞIİÖŞÜ", { ...e.styleOf(b.lines[0]), align: "justify", underline: true });
      expect(res.fontFallback).toBe(true); // yeni karakterler subset fontta yok → yedek font
      const out = e.save();
      fs.mkdirSync("tests/out", { recursive: true });
      const re = new PdfEngine(loader);
      re.open(out);
      fs.writeFileSync(`tests/out/${f}.png`, re.renderPage(0, 1.3));
      const txt = re.pageText(0).replace(/\s+/g, " ");
      expect(txt).toContain("GERÇEK TEST: çğıİöşü ÇĞIİÖŞÜ");
      for (const o of orig) if (o.trim().length > 5) expect(txt).not.toContain(o);
      expect(res.overflow).toBe(false);
    });

    it(`${f}: görseller taşınabilir/silinebilir (varsa) ve sayfa işlemleri çalışır`, () => {
      const e = new PdfEngine(loader);
      if (e.open(new Uint8Array(fs.readFileSync(`${dir}/${f}`))).readOnly) {
        expect(() => e.rotatePages([0], 90)).toThrow(/izin vermiyor/);
        return;
      }
      const imgs = e.getImages(0);
      if (imgs.length) {
        const before = e.pageText(0);
        const m = e.transformImage(0, 0, [1, 0, 0, 1, 10, 10])!;
        expect(m.bbox[0]).toBeCloseTo(imgs[0].bbox[0] + 10, 0);
        expect(e.pageText(0)).toBe(before);
        e.deleteImage(0, e.getImages(0).length - 1);
      }
      e.rotatePages([0], 90);
      e.insertBlankPage(1);
      e.insertPagesFrom(e.save(), e.pageCount());
      expect(e.pageCount()).toBe(4);
    });
  }
});
