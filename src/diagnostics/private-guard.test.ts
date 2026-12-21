import { describe, expect, it } from "vitest";
// @ts-expect-error saf JS betik
import { findLeaks } from "../../scripts/private-guard.mjs";

describe("gizlilik koruması", () => {
  it("gerçek belge klasörlerini, sorun paketlerini ve Overall.pdf'i yakalar", () => {
    const bad = findLeaks(["tests/private/Overall.pdf", "tests/private-fixtures/B-001/x.pdf", "a/SiddikPDF-Sorun-20261221-1200.zip", "Overall.pdf", "tests\\private\\extra\\cks.pdf"]);
    expect(bad).toHaveLength(5);
  });
  it("normal dosyalara dokunmaz", () => {
    expect(findLeaks(["tests/fixtures/form.pdf", "tests/fixtures/regression/B-004-x.pdf", "src/app.css", "docs/test/BULGULAR.md"])).toEqual([]);
  });
  it("depoda şu an sızıntı yok", async () => {
    const { execFileSync } = await import("node:child_process");
    const files = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
    expect(findLeaks(files)).toEqual([]);
  });
});
