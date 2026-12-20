import { describe, expect, it } from "vitest";
// @ts-expect-error saf JS
import { buildLatest, validateLatest } from "../scripts/updater-lib.mjs";

const SIG = "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVTdGVzdA==";
const mk = () => buildLatest({ version: "1.2.0", notes: "- yeni özellik\n", repo: "ozantekin/siddik-pdf", sigs: { mac: SIG + "\n", windows: SIG }, now: new Date("2026-01-01T00:00:00Z") });

describe("latest.json", () => {
  it("üretilen dosya Tauri biçimindedir ve doğrulamadan geçer", () => {
    const j = mk();
    expect(j.platforms["windows-x86_64"].url).toBe("https://github.com/ozantekin/siddik-pdf/releases/download/v1.2.0/SiddikPDF-1.2.0-Windows.exe");
    expect(j.platforms["darwin-aarch64"]).toEqual(j.platforms["darwin-x86_64"]); // evrensel
    expect(validateLatest(j, { version: "1.2.0", repo: "ozantekin/siddik-pdf" })).toEqual([]);
  });
  it("eksik/bozuk alanları yakalar", () => {
    const j = mk(); delete j.platforms["windows-x86_64"]; j.platforms["darwin-aarch64"].signature = "";
    const e = validateLatest(j, { version: "1.2.0" });
    expect(e.join()).toMatch(/windows-x86_64 eksik/); expect(e.join()).toMatch(/imza/);
  });
  it("GitHub dışı adresi ve yanlış sürümü reddeder", () => {
    const j = mk(); j.platforms["windows-x86_64"].url = "https://evil.example.com/a.exe";
    expect(validateLatest(j, { version: "1.2.0" }).join()).toMatch(/izinsiz adres/);
    expect(validateLatest(mk(), { version: "1.3.0" }).join()).toMatch(/beklenen 1.3.0/);
  });
});
