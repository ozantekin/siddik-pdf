import { describe, expect, it } from "vitest";
import { docSummary, formatLine, scrub, shortHash } from "./scrub";
import { logError, logInfo, setLogSink } from "./logger";

const SECRET_TEXT = "Çok Gizli Maaş Bordrosu 48.250 TL";
const PATHS = ["/Users/ozan/Belgeler/Maaş Bordrosu.pdf", "C:\\Users\\Sıddık\\Masaüstü\\rapor.pdf", "/home/ahmet/x/y.pdf", "\\\\sunucu\\paylasim\\a\\b.pdf"];

describe("günlük temizleme", () => {
  it("tam yolları siler", () => {
    for (const p of PATHS) {
      const out = scrub(`Dosya açılamadı: ${p} (hata)`);
      expect(out).not.toMatch(/ozan|Sıddık|ahmet|sunucu|Belgeler|Masaüstü|rapor|Maaş/);
      expect(out).toContain("<yol>");
    }
  });
  it("adresleri yalnızca ana makineye indirger", () => {
    expect(scrub("hata tauri://localhost/assets/index-abc.js:1:2")).toBe("hata tauri://localhost/…");
  });
  it("belge özeti ad vermez, parmak izi verir", () => {
    const s = docSummary("Maaş Bordrosu.pdf", 12, 2.4 * 1048576);
    expect(s).toMatch(/^belge_[0-9a-f]{4}\.pdf, 12 sayfa, 2,4 MB$/);
    expect(s).not.toContain("Maaş");
    expect(shortHash("a.pdf")).toBe(shortHash("a.pdf"));
    expect(shortHash("a.pdf")).not.toBe(shortHash("b.pdf"));
  });
  it("uzun metni kısaltır", () => expect(scrub("x".repeat(1000)).length).toBeLessThan(310));
});

describe("örnek düzenleme akışı günlüğü", () => {
  it("test metni, tam yol ve kullanıcı adı günlüğe girmez", () => {
    const lines: string[] = [];
    setLogSink((l) => { lines.push(l); });
    // Gerçek akıştaki çağrılar: açma, düzenleme, kaydetme, hata (iletide yol ve metin geçse bile)
    logInfo("belge_acildi", { belge: docSummary("Maaş Bordrosu.pdf", 3, 90000), sureMs: 41 });
    logInfo("metin_duzenlendi", { blok: 2, karakter: SECRET_TEXT.length }); // metnin kendisi değil, uzunluğu
    logError("kaydet_basarisiz", new Error(`yazılamadı ${PATHS[0]} içerik=${SECRET_TEXT}`), { islem: "kaydet" });
    logError("kaydet_basarisiz", new Error(`yazılamadı ${PATHS[1]}`));
    const all = lines.join("\n");
    expect(all).not.toMatch(/ozan|Sıddık\\|Masaüstü|rapor\.pdf|Maaş Bordrosu\.pdf/);
    expect(all).toContain("belge_");
    expect(formatLine("bilgi", "x", { a: 1 })).toMatch(/^\d{4}-\d\d-\d\dT.* bilgi x a=1$/);
  });
});

describe("sorun notu sızıntı güvencesi", () => {
  it("kullanıcının notuna yapıştırdığı tam yollar temizlenir", () => {
    const t = scrub("Dosya C:\\Users\\sıddık\\Masaüstü\\gizli maaş.pdf açılmadı, /Users/ali/Belgeler/x.pdf de", 4000);
    expect(t).not.toMatch(/Users|Masaüstü|Belgeler/);
  });
});
