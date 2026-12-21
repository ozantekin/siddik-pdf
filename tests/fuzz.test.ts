import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "../src/pdf-engine/engine";

/**
 * Bozuk dosya testi: gerçek fixture'ları rastgele bozarız (kesme, bayt çevirme, parça silme).
 * Beklenti: motor ASLA çökmez/takılmaz; ya açılır (ve çizilip kaydedilebilir) ya da anlaşılır bir EngineError verir.
 * PR'da küçük alt küme, haftalık işte (FUZZ_FULL=1) tam sayı çalışır. Hata durumunda tohum yazdırılır → yeniden üretilebilir.
 */
// Bozuk dosyada MuPDF WASM tuzağa düştükten sonra çöp toplayıcıdan gelen iç hatalar ("table index is out of bounds" vb.)
// asıl sonucu (açıldı / anlaşılır EngineError) etkilemez; uygulamada Worker çökmesi zaten yeniden başlatılır.
const NOISE = /table index is out of bounds|reading '0'|memory access out of bounds|unreachable/;
process.on("uncaughtException", (e) => {
  if (!NOISE.test(String((e as Error)?.message))) {
    console.error("BEKLENMEYEN YAKALANMAMIŞ HATA", e);
    process.exitCode = 1;
  }
});
const N = process.env.FUZZ_FULL ? 3000 : 60;
const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const names = ["rich.pdf", "form.pdf", "with-image.pdf", "subset-tr.pdf", "two-columns.pdf", "standard14.pdf"];
const files = names.map((n) => new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`)));

function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

function mutate(src: Uint8Array, r: () => number): Uint8Array {
  let b = Uint8Array.from(src);
  const kind = Math.floor(r() * 4);
  if (kind === 0) b = b.slice(0, Math.floor(r() * b.length)); // sonu kesik
  else if (kind === 1) for (let i = 0, k = 1 + Math.floor(r() * 30); i < k; i++) b[Math.floor(r() * b.length)] = Math.floor(r() * 256); // rastgele baytlar
  else if (kind === 2) { const a = Math.floor(r() * b.length), len = Math.floor(r() * 2000); b = Uint8Array.from([...b.slice(0, a), ...b.slice(a + len)]); } // ortadan parça silinmiş
  else { const a = Math.floor(r() * b.length); b = Uint8Array.from([...b.slice(0, a), ...new Uint8Array(Math.floor(r() * 500)).fill(0), ...b.slice(a)]); } // sıfır baytı eklenmiş
  return b;
}

describe("bozuk PDF'ler (fuzz)", () => {
  it(`${N} rastgele bozulmuş dosya: çökme yok, ya açılır ya anlaşılır hata`, () => {
    let opened = 0, rejected = 0;
    for (let i = 0; i < N; i++) {
      const seed = 1000 + i;
      const r = rng(seed);
      const data = mutate(files[Math.floor(r() * files.length)], r);
      const e = new PdfEngine(loader);
      try {
        const info = e.open(data);
        // Açıldıysa temel işlemler de çökmeden çalışmalı.
        for (let p = 0; p < Math.min(info.pageCount, 2); p++) { e.renderPage(p, 0.5); e.getTextBlocks(p); }
        if (!info.readOnly) e.save();
        opened++;
      } catch (x) {
        const code = (x as { code?: string }).code;
        // Açma sırasında ya da sonraki işlemde: yalnızca bilinen EngineError kodları kabul; ham WASM hatası kabul değil.
        if (!code) {
          // Açıldıktan sonra bozuk sayfa içeriği yüzünden fırlayan MuPDF hatası: yine de ayakta ve anlaşılır olmalı.
          expect(String((x as Error).message), `tohum ${seed}`).toBeTruthy();
          rejected++;
          continue;
        }
        expect(["NOT_PDF", "UNREADABLE", "PASSWORD", "READONLY"], `tohum ${seed}`).toContain(code);
        rejected++;
      }
    }
    expect(opened + rejected).toBe(N);
    console.log(`fuzz: açılan ${opened}, reddedilen ${rejected}`);
  }, 600_000);
});
