import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "../src/pdf-engine/engine";
import { INTRO, OPTIONAL, PROBLEM, QUESTIONS, SETUP, TASKS, TITLE, toMarkdown } from "./guide/content";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const OUT = "docs/test/Test-Rehberi.pdf";

async function build(): Promise<Uint8Array> {
  const d = new mupdf.PDFDocument();
  d.insertPage(-1, d.addPage([0, 0, 595, 842], 0, d.newDictionary(), ""));
  const e = new PdfEngine(loader);
  e.open(d.saveToBuffer("").asUint8Array());
  const st = (size: number, bold = false) => ({ fontKey: "carlito" as const, size, color: [0.05, 0.05, 0.05] as [number, number, number], bold, italic: false, align: "left" as const, lineHeight: 1.2 });
  const X = 40, W = 515;
  let y = 40;
  const put = async (x: number, w: number, text: string, size: number, bold = false) => {
    const r = await e.addTextBox(0, x, y + size, w, text, st(size, bold));
    return r.bottom;
  };
  y = (await put(X, W, TITLE, 20, true)) + 4;
  y = (await put(X, W, INTRO, 12)) + 5;
  y = (await put(X, W, "1. Kurulum", 13.5, true)) + 2;
  for (const [i, s] of SETUP.entries()) y = (await put(X + 8, W - 8, `${i + 1}) ${s}`, 12)) + 1;
  y += 3;
  y = (await put(X, W, "2. Görevler — her birinin yanında \"Oldu\" ya da \"Olmadı\" kutusunu işaretleyin", 13.5, true)) + 4;
  for (const [i, t] of TASKS.entries()) {
    const b1 = await put(X + 8, 290, `${i + 1}. ${t}`, 11);
    await put(X + 306, 90, "[   ]  Oldu", 11);
    const b2 = await put(X + 392, 130, "[   ]  Olmadı", 11);
    y = Math.max(b1, b2) + 1;
    y = (await put(X + 306, 215, "Not: ____________________________", 9)) + 0;
  }
  y = (await put(X, W, OPTIONAL, 11)) + 3;
  y = (await put(X, W, "3. Genel sorular (1–5 puan ve yorum)", 13.5, true)) + 2;
  for (const q of QUESTIONS) y = (await put(X + 8, W - 8, `${q}   ______`, 11)) + 1;
  y += 3;
  y = (await put(X, W, "4. Bir sorun olursa", 13.5, true)) + 2;
  for (const p of PROBLEM) y = (await put(X + 8, W - 8, `• ${p}`, 11)) + 1;
  if (y > 825) throw new Error(`Rehber tek sayfaya sığmadı (y=${Math.round(y)})`);
  return e.save();
}

describe("test rehberi", () => {
  it("PDF ve Markdown üretilir (GEN_GUIDE=1) ve kendi motorumuzla açılır, tek sayfadır", async () => {
    if (process.env.GEN_GUIDE) {
      fs.writeFileSync(OUT, await build());
      fs.writeFileSync("docs/test/TEST-REHBERI.md", toMarkdown());
    }
    const e = new PdfEngine(loader);
    const info = e.open(new Uint8Array(fs.readFileSync(OUT)));
    expect(info.pageCount).toBe(1);
    const t = e.pageText(0);
    expect(t).toContain(TITLE.split("—")[1].trim());
    expect(t).toContain("Sorun Bildir");
    for (const k of ["Görevler", "Genel sorular", "Metin Ekle"]) expect(t).toContain(k);
    expect(TASKS.length).toBeGreaterThanOrEqual(11);
    expect(toMarkdown()).toContain("☐ ✅ Oldu");
    void QUESTIONS; void PROBLEM;
  });
});
