import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const open = (n: string) => { const e = new PdfEngine(loader); e.open(new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`))); return e; };

describe("düzenlenemeyen metin türleri kilitlenir (bozulmasın)", () => {
  for (const [file, re] of [["type3.pdf", /Type3/], ["rtl.pdf", /Sağdan sola/], ["vertical.pdf", /Dikey/]] as const) {
    it(`${file}: blok kilitli ve motor da düzenlemeyi reddeder`, async () => {
      const e = open(file);
      const blocks = e.getTextBlocks(0);
      expect(blocks.length).toBeGreaterThan(0);
      expect(blocks[0].locked).toMatch(re);
      const before = e.save().length;
      await expect(e.editBlock(0, blocks[0], "yeni", e.styleOf(blocks[0].lines[0]))).rejects.toThrow(re);
      expect(e.canUndo()).toBe(false); // geri alma yığınına bir şey girmedi
      expect(e.save().length).toBe(before); // belge değişmedi
    });
  }
  it("normal metin kilitli değil", () => {
    const e = open("standard14.pdf");
    expect(e.getTextBlocks(0).every((b) => !b.locked)).toBe(true);
  });
});
