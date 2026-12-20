import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";
import type { FontKey, TextStyle } from "./text-model";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const style = (fontKey: FontKey, bold = false, italic = false): TextStyle => ({ fontKey, size: 14, color: [0, 0, 0], bold, italic, align: "left", lineHeight: 1.2 });
const TR = "Çağrı Şükrü İğdır ığüşöç";

describe("Carlito / Caladea", () => {
  for (const [key, name] of [["carlito", "Carlito"], ["caladea", "Caladea"]] as const)
    for (const [bold, italic] of [[false, false], [true, false], [false, true], [true, true]]) {
      it(`${name} ${bold ? "kalın " : ""}${italic ? "italik" : "düz"}: Türkçe yazılır, okunur ve gömülür`, async () => {
        const e = new PdfEngine(loader);
        e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
        await e.addTextBox(0, 72, 400, 450, TR, style(key, bold, italic));
        const out = e.save();
        const re = new PdfEngine(loader);
        re.open(out);
        expect(re.pageText(0)).toContain(TR);
        const fonts: string[] = [];
        mupdf.Document.openDocument(out, "application/pdf").loadPage(0).toStructuredText("").walk({ onChar: (_c, _o, f) => fonts.push(f.getName()) });
        expect(fonts.some((n) => n.includes(name))).toBe(true);
      });
    }

  it("Carlito, Calibri'ye yakın dar ölçü verir (Liberation Sans'tan daha dar)", async () => {
    const mk = async (k: FontKey) => {
      const e = new PdfEngine(loader);
      e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
      await e.addTextBox(0, 72, 400, 900, "Ödeme günü planlandığı gibi cuma günü yapılacaktır", style(k));
      return e.getTextBlocks(0).flatMap((b) => b.lines).find((l) => l.text.includes("Ödeme"))!.bbox;
    };
    const c = await mk("carlito"), l = await mk("sans");
    expect(c[2] - c[0]).toBeLessThan(l[2] - l[0]);
  });
});
