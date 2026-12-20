import { describe, expect, it } from "vitest";
// @ts-expect-error saf JS betik modülü
import { bump, hasEntries, notesFor, releaseChangelog, unreleasedBody } from "../scripts/version-lib.mjs";

describe("sürüm artırma", () => {
  it.each([
    ["1.0.0", "patch", "1.0.1"], ["1.0.1", "minor", "1.1.0"], ["1.1.0", "major", "2.0.0"],
    ["1.1.0", "beta", "1.1.1-beta.0"], ["1.1.1-beta.0", "beta", "1.1.1-beta.1"],
    ["1.0.0-beta.1", "patch", "1.0.0"], ["1.0.3-beta.2", "minor", "1.1.0"],
  ])("%s + %s → %s", (v, k, want) => expect(bump(v, k)).toBe(want));
  it("geçersiz sürümü reddeder", () => expect(() => bump("1.0", "patch")).toThrow());
});

const MD = `# Sürüm notları\n\n## [Yayınlanmamış]\n\n### Eklendi\n- Yeni şey\n\n## [1.0.0] - 2026-01-01\n\n- Eski şey\n`;
describe("changelog", () => {
  it("yayınlanmamış bölümü okur; başlık tek başına içerik sayılmaz", () => {
    expect(hasEntries(unreleasedBody(MD))).toBe(true);
    expect(hasEntries("### Eklendi\n")).toBe(false);
  });
  it("sürüm kesilince bölüm başlık alır ve üste boş yayınlanmamış gelir", () => {
    const out = releaseChangelog(MD, "1.1.0", "2026-02-02");
    expect(out).toContain("## [Yayınlanmamış]\n\n## [1.1.0] - 2026-02-02");
    expect(hasEntries(unreleasedBody(out))).toBe(false);
    expect(notesFor(out, "1.1.0")).toContain("- Yeni şey");
    expect(notesFor(out, "1.0.0")).toBe("- Eski şey");
  });
  it("sürüm bölümü yoksa (deneme sürümü) yayınlanmamış kullanılır", () => expect(notesFor(MD, "1.1.0-beta.0")).toContain("Yeni şey"));
});
