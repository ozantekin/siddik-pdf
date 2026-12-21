import { describe, expect, it } from "vitest";
import { cropRgba, estimateSkew, inkBox, rotateRgba, whiteToAlpha, type Rgba } from "./image-ops";
import { addToList, MAX_SIGNATURES, type SavedSignature } from "./storage";

function blank(w: number, h: number, bg = 255): Rgba {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = bg, (data[i + 3] = 255);
  return { data, width: w, height: h };
}
const set = (img: Rgba, x: number, y: number, v = 0) => { const o = (y * img.width + x) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = v; };

describe("imza görüntü işleme", () => {
  it("beyaz arka planı saydam yapar, koyu mürekkebi korur", () => {
    const img = blank(20, 20);
    set(img, 5, 5, 0);
    const o = whiteToAlpha(img);
    expect(o.data[(5 * 20 + 5) * 4 + 3]).toBe(255);
    expect(o.data[0 + 3]).toBe(0);
  });
  it("eşik yükseldikçe daha fazla gri korunur", () => {
    const img = blank(4, 4);
    set(img, 1, 1, 200);
    expect(whiteToAlpha(img, 180).data[(1 * 4 + 1) * 4 + 3]).toBe(0);
    expect(whiteToAlpha(img, 250).data[(1 * 4 + 1) * 4 + 3]).toBeGreaterThan(150);
  });
  it("mürekkep kutusunu bulur ve kırpar; boşta null", () => {
    const img = whiteToAlpha(blank(30, 30));
    expect(inkBox(img)).toBeNull();
    const b = blank(30, 30);
    set(b, 10, 12); set(b, 20, 15);
    const a = whiteToAlpha(b);
    expect(inkBox(a)).toEqual([10, 12, 20, 15]);
    const c = cropRgba(a, [10, 12, 20, 15], 2);
    expect([c.width, c.height]).toEqual([15, 8]);
  });
  it("eğik çizgiyi döndürerek düzeltir", () => {
    // ~8° eğik uzun yatay çizgi
    const img = whiteToAlpha(blank(200, 120));
    const a = whiteToAlpha((() => { const b = blank(200, 120); for (let x = 20; x < 180; x++) { const y = Math.round(60 + (x - 100) * Math.tan((8 * Math.PI) / 180)); set(b, x, y); set(b, x, y + 1); } return b; })());
    void img;
    const est = estimateSkew(a);
    expect(Math.abs(est - 8)).toBeLessThanOrEqual(1.5);
    const fixed = rotateRgba(a, -est);
    const box = inkBox(fixed)!;
    expect(box[3] - box[1]).toBeLessThan(8); // neredeyse yatay
  });
  it("döndürme tuvali büyütür, 0° aynı görüntüyü döndürür", () => {
    const img = blank(10, 10);
    expect(rotateRgba(img, 0)).toBe(img);
    const r = rotateRgba(img, 45);
    expect(r.width).toBeGreaterThan(10);
  });
});

describe("kayıtlı imza listesi", () => {
  const mk = (kind: "signature" | "initials", id: string): SavedSignature => ({ id, kind, dataUrl: "data:,", w: 1, h: 1 });
  it("en çok 5 imza; paraf ayrı ve tek", () => {
    let list: SavedSignature[] = [];
    for (let i = 0; i < MAX_SIGNATURES; i++) list = addToList(list, mk("signature", String(i))).list;
    expect(list).toHaveLength(5);
    const r = addToList(list, mk("signature", "x"));
    expect(r.full).toBe(true);
    expect(r.list).toHaveLength(5);
    const p1 = addToList(list, mk("initials", "p1")).list;
    expect(p1).toHaveLength(6);
    const p2 = addToList(p1, mk("initials", "p2")).list;
    expect(p2.filter((x) => x.kind === "initials")).toHaveLength(1);
    expect(p2).toHaveLength(6);
  });
});
