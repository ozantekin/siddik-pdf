import { describe, expect, it } from "vitest";
import { clampZoom, scrollAfterZoom } from "./pinch";

describe("kıstırma yakınlaştırma", () => {
  it("imlecin altındaki belge noktası yakınlaştırmadan sonra aynı yerde kalır", () => {
    const scroll = 300, cursor = 200, z0 = 1, z1 = 2;
    const docPoint = (scroll + cursor) / z0;
    const s1 = scrollAfterZoom(scroll, cursor, z0, z1);
    expect((s1 + cursor) / z1).toBeCloseTo(docPoint);
  });
  it("zoom aynıysa kaydırma değişmez", () => expect(scrollAfterZoom(120, 50, 1.5, 1.5)).toBeCloseTo(120));
  it("sınırlar", () => { expect(clampZoom(0.01)).toBe(0.2); expect(clampZoom(99)).toBe(5); expect(clampZoom(1)).toBe(1); });
});
