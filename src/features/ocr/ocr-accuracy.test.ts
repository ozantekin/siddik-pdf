import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "../../pdf-engine/engine";
import { rotateGray, type Gray } from "../../pdf-engine/ocr-prep";
import { runOcr } from "./ocr";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const paths = { langPath: "public/ocr/lang" };
const norm = (t: string) => t.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N}]+/gu, " ").split(" ").filter((w) => w.length >= 3 && !/^[çğıiöşü]+$/.test(w)); // yalnızca ayırıcı harflerden oluşan stres satırları gerçek kelime değildir

function scanOf(fixture: string, degrade: boolean): { e: PdfEngine; truth: string[] } {
  const src = new PdfEngine(loader);
  src.open(new Uint8Array(fs.readFileSync(`tests/fixtures/${fixture}`)));
  const truth = norm(src.pageText(0));
  const pix = mupdf.Document.openDocument(fs.readFileSync(`tests/fixtures/${fixture}`), "application/pdf").loadPage(0).toPixmap(mupdf.Matrix.scale(300 / 72, 300 / 72), mupdf.ColorSpace.DeviceGray, false, true);
  const w = pix.getWidth(), h = pix.getHeight(), st = pix.getStride(), px = pix.getPixels();
  let g: Gray = { data: new Uint8Array(w * h), width: w, height: h };
  for (let y = 0; y < h; y++) g.data.set(px.subarray(y * st, y * st + w), y * w);
  if (degrade) {
    g = rotateGray(g, 2.5); // saat yönünde 2,5° eğik tarama
    let seed = 11;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
        const noise = ((seed >>> 8) & 31) - 16; // ±16 gürültü
        const shade = 0.72 + 0.28 * (x / w) * (1 - 0.3 * (y / h)); // sol tarafı gölgeli
        g.data[y * w + x] = Math.max(0, Math.min(255, g.data[y * w + x] * shade + noise));
      }
  }
  const out = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, 0, w, h], false);
  const dst = out.getPixels(), ost = out.getStride();
  for (let y = 0; y < h; y++) dst.set(g.data.subarray(y * w, (y + 1) * w), y * ost);
  const png = out.asPNG().slice();
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync(`tests/fixtures/${fixture}`)));
  e.insertBlankPage(1, 595.28, 841.89);
  return Object.assign({ e, truth }, { png }) as never;
}

async function recall(opts: { degrade: boolean; prep: boolean; fixture?: string }): Promise<{ recall: number; found: number; total: number }> {
  const s = scanOf(opts.fixture ?? "subset-tr.pdf", opts.degrade) as unknown as { e: PdfEngine; truth: string[]; png: Uint8Array };
  await s.e.addImage(1, s.png, 0, 0, 595.28);
  s.e.deletePages([0]);
  const prep = opts.prep ? { deskew: true, clean: true } : null;
  const res = await runOcr({ renderPage: (i, sc) => s.e.renderPage(i, sc), renderForOcr: (i, sc, o) => s.e.renderForOcr(i, sc, o) }, [0], paths, undefined, undefined, prep);
  const got = new Map<string, number>();
  for (const w of res[0].words) for (const t of norm(w.text)) got.set(t, (got.get(t) ?? 0) + 1);
  let found = 0;
  const missed: string[] = [];
  const all = res[0].words.map((w) => w.text).join(" ");
  for (const t of s.truth) if ((got.get(t) ?? 0) > 0) { found++; got.set(t, got.get(t)! - 1); } else missed.push(t);
  if (process.env.OCR_DEBUG) console.log("OCR-MISS", JSON.stringify({ opts, missed, all }));
  return { recall: found / s.truth.length, found, total: s.truth.length };
}

describe("OCR doğruluğu (kelime yakalama oranı)", { timeout: 600000 }, () => {
  it("doğal metinli belgelerde temiz tarama ≥ %95, bozuk taramada ön işleme büyük fark yaratır", async () => {
    const rows: Record<string, unknown> = {};
    let cleanFound = 0, cleanTotal = 0, prepFound = 0, prepTotal = 0, rawFound = 0;
    for (const fx of ["subset-tr.pdf", "two-columns.pdf", "standard14.pdf"]) {
      const clean = await recall({ degrade: false, prep: true, fixture: fx });
      const raw = await recall({ degrade: true, prep: false, fixture: fx });
      const prep = await recall({ degrade: true, prep: true, fixture: fx });
      rows[fx] = { clean: clean.recall, badRaw: raw.recall, badPrep: prep.recall, words: clean.total };
      cleanFound += clean.found; cleanTotal += clean.total; prepFound += prep.found; prepTotal += prep.total; rawFound += raw.found;
    }
    console.log("OCR-ACC", JSON.stringify(rows), JSON.stringify({ clean: cleanFound / cleanTotal, badPrep: prepFound / prepTotal, badRaw: rawFound / prepTotal }));
    expect(cleanFound / cleanTotal).toBeGreaterThanOrEqual(0.95);
    expect(prepFound / prepTotal).toBeGreaterThanOrEqual(0.9);
    expect(prepFound).toBeGreaterThan(rawFound);
  });

});
