import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { openPdf, pageLines, pageText, replaceLine, save } from "./spike";

const fx = (n: string) => new Uint8Array(fs.readFileSync(`tests/fixtures/${n}`));
const sans = new Uint8Array(fs.readFileSync("src/pdf-engine/fonts/LiberationSans-Regular.ttf"));
const NEW = "Yeni metin: çğıİöşü ÇĞIİÖŞÜ";

describe("Faz 0 spike: sil + Türkçe yaz + kaydet + yeniden aç", () => {
  for (const [name, needle] of [
    ["subset-tr.pdf", "Ödeme günü"],
    ["standard14.pdf", "Standard fourteen"],
    ["two-columns.pdf", "Sol sütun satır 3"],
  ] as const) {
    it(name, () => {
      const doc = openPdf(fx(name));
      const line = pageLines(doc, 0).find((l) => l.text.includes(needle));
      expect(line, "satır bulunamadı").toBeTruthy();
      const original = line!.text;
      replaceLine(doc, { pageIndex: 0, line: line!, newText: NEW, fontData: sans });
      const out = save(doc);

      const re = openPdf(out);
      const txt = pageText(re, 0);
      expect(txt).toContain(NEW); // seçilebilir/aranabilir + Türkçe doğru
      expect(txt).not.toContain(original); // gerçekten silinmiş
      // ham içerikte de kalmamalı (sayfa içerik akışları)
      const raw = Buffer.from(out).toString("latin1");
      expect(raw).not.toContain(original);
    });
  }
});
