import { describe, expect, it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { PdfEngine } from "./engine";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const fresh = () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
  e.setAuthor("Sıddık Abi");
  return e;
};
const reopen = (e: PdfEngine) => {
  const e2 = new PdfEngine(loader);
  e2.open(e.save());
  return e2;
};
const ink = (png: Uint8Array) => {
  const im = new mupdf.Image(png), px = im.toPixmap(), d = px.getPixels();
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i] < 200 || d[i + 1] < 200 || d[i + 2] < 200) n++;
  return n;
};

describe("işaretleme v2", () => {
  it("şekiller standart annotation olarak kaydedilir ve yeniden açılınca listelenir", () => {
    const e = fresh();
    e.addShape(0, "Square", [50, 50], [150, 100], [1, 0, 0], null, 2);
    e.addShape(0, "Circle", [200, 50], [300, 120], [0, 0, 1], [1, 1, 0], 3);
    e.addShape(0, "Line", [50, 200], [250, 220], [0, 0, 0], null, 2);
    e.addShape(0, "Arrow", [50, 300], [250, 320], [0, 0.5, 0], null, 2);
    const e2 = reopen(e);
    const c = e2.listComments();
    expect(c.map((x) => x.type)).toEqual(["Square", "Circle", "Line", "Line"]);
    expect(c.every((x) => x.author === "Sıddık Abi")).toBe(true);
    expect(c[1].fill).not.toBeNull();
    expect(c[0].fill).toBeNull();
  });

  it("şekiller sayfada görünür (boş sayfaya göre piksel artar)", () => {
    const e = fresh();
    const before = ink(e.renderPage(0, 1));
    e.addShape(0, "Square", [50, 400], [200, 500], [1, 0, 0], [1, 0.8, 0.8], 4);
    expect(ink(e.renderPage(0, 1))).toBeGreaterThan(before + 200);
  });

  it("metin kutusu yorumu Türkçe karakterlerle kaydedilir", () => {
    const e = fresh();
    e.addFreeText(0, [60, 600, 300, 640], "Şişli çağrı: ığüöç İĞ", 12, [0, 0, 0.6]);
    const c = reopen(e).listComments();
    expect(c).toHaveLength(1);
    expect(c[0].type).toBe("FreeText");
    expect(c[0].contents).toBe("Şişli çağrı: ığüöç İĞ");
  });

  it("taşı, renk değiştir, sil ve geri al", () => {
    const e = fresh();
    const i = e.addShape(0, "Square", [50, 50], [150, 100], [1, 0, 0], null, 2);
    const r0 = e.listComments()[0].rect;
    expect(e.moveComment(0, i, 40, 25)).toBe(true);
    const r1 = e.listComments()[0].rect;
    expect(r1[0] - r0[0]).toBeCloseTo(40, 0);
    expect(r1[1] - r0[1]).toBeCloseTo(25, 0);
    expect(e.recolorComment(0, i, [0, 0.6, 0.2], [0.9, 1, 0.9])).toBe(true);
    const c = e.listComments()[0];
    expect(c.color[1]).toBeCloseTo(0.6, 1);
    expect(c.fill).not.toBeNull();
    expect(e.deleteComment(0, i)).toBe(true);
    expect(e.listComments()).toHaveLength(0);
    e.undo();
    expect(e.listComments()).toHaveLength(1);
  });

  it("vurgu metne bağlıdır: taşınamaz ama silinebilir; çizim ve not taşınır", () => {
    const e = fresh();
    const [bx0, by0, bx1, by1] = e.getTextBlocks(0)[0].bbox;
    expect(e.addMarkup(0, "Highlight", [bx0 + 1, (by0 + by1) / 2], [bx1 - 1, (by0 + by1) / 2], [1, 1, 0])).toBeGreaterThan(0);
    const n = e.addNote(0, 300, 300, "not");
    const k = e.addInk(0, [[[100, 400], [150, 420], [200, 400]]], [0, 0, 0], 2);
    const list = e.listComments();
    const hl = list.find((c) => c.type === "Highlight")!;
    expect(hl.movable).toBe(false);
    expect(e.moveComment(0, hl.index, 10, 10)).toBe(false);
    expect(e.moveComment(0, n, 10, 10)).toBe(true);
    expect(e.moveComment(0, k, 10, 10)).toBe(true);
    expect(e.deleteComment(0, hl.index)).toBe(true);
  });

  it("form alanı ve bağlantılar yorum listesine girmez, silinemez", () => {
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/form.pdf")));
    expect(e.listComments()).toHaveLength(0);
    expect(e.deleteComment(0, 0)).toBe(false);
  });

  it("kalıcı hale getirme: işaretleme annotation olmaktan çıkar, görünüm kalır", () => {
    const e = fresh();
    e.addShape(0, "Square", [50, 400], [200, 500], [1, 0, 0], [1, 0.8, 0.8], 4);
    const before = ink(e.renderPage(0, 1));
    e.flattenAnnotations();
    expect(e.listComments()).toHaveLength(0);
    expect(ink(e.renderPage(0, 1))).toBeGreaterThan(before - 50);
    expect(Math.abs(ink(e.renderPage(0, 1)) - before)).toBeLessThan(before * 0.05);
  });

  it("başkasının eklediği işaretleme yazarıyla korunur", () => {
    const e = fresh();
    e.setAuthor("Ayşe");
    e.addShape(0, "Square", [50, 50], [100, 100], [1, 0, 0], null, 2);
    e.setAuthor("");
    e.addShape(0, "Circle", [150, 50], [200, 100], [1, 0, 0], null, 2);
    const c = reopen(e).listComments();
    expect(c[0].author).toBe("Ayşe");
    expect(c[1].author).toBe("");
  });
});

describe("paraf (tüm sayfalara)", () => {
  it("her sayfanın sağ alt köşesine tek geri al adımıyla yerleşir; ilk sayfa atlanabilir", () => {
    const png = new Uint8Array(fs.readFileSync("tests/fixtures/sig.png"));
    const e = new PdfEngine(loader);
    e.open(new Uint8Array(fs.readFileSync("tests/fixtures/big-300.pdf")));
    const total = e.pageCount();
    const n = e.stampInitials(png, { skipFirst: true, width: 48, margin: 24 });
    expect(n).toBe(total - 1);
    expect(e.getImages(0).length).toBe(0);
    const last = e.getImages(total - 1);
    expect(last.length).toBe(1);
    const { width: sw, height: sh } = e.allPageSizes()[total - 1];
    expect(last[0].bbox[2]).toBeCloseTo(sw - 24, 0);
    expect(last[0].bbox[3]).toBeCloseTo(sh - 24, 0);
    e.undo();
    expect(e.getImages(total - 1).length).toBe(0);
  });
});
