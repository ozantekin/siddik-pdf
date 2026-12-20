import { describe, expect, it } from "vitest";
import { MAX_PAGE_PIXELS, pagesFor, printCss, printScale } from "./print-utils";

describe("yazdırma yardımcıları", () => {
  it("A4 için 300 DPI ölçeği", () => expect(printScale(595, 842)).toBeCloseTo(300 / 72, 5));
  it("dev sayfada piksel sınırı korunur", () => {
    const s = printScale(2384, 3370); // A0
    expect(2384 * s * 3370 * s).toBeLessThanOrEqual(MAX_PAGE_PIXELS * 1.001);
    expect(s).toBeLessThan(300 / 72);
  });
  it("sayfa aralığı seçimi", () => {
    expect(pagesFor({ kind: "all" }, 3, 1)).toEqual([0, 1, 2]);
    expect(pagesFor({ kind: "current" }, 3, 1)).toEqual([1]);
    expect(pagesFor({ kind: "custom", text: "1-2,5" }, 5, 0)).toEqual([0, 1, 4]);
    expect(pagesFor({ kind: "custom", text: "9" }, 5, 0)).toBeNull();
    expect(pagesFor({ kind: "custom", text: "abc" }, 5, 0)).toBeNull();
  });
  it("yazdırma CSS'i: sayfa boyutu, uygulamayı gizler", () => {
    const css = printCss({ width: 595, height: 842 }, true);
    expect(css).toContain("size:595pt 842pt");
    expect(css).toContain(".app{display:none!important}");
    expect(css).toContain("object-fit:contain");
    expect(printCss({ width: 595, height: 842 }, false)).toContain("var(--w)");
  });
});
