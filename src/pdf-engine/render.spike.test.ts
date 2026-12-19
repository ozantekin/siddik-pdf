import { it } from "vitest";
import fs from "node:fs";
import * as mupdf from "mupdf";
import { openPdf, pageLines, replaceLine, save } from "./spike";

it("render PNG (görsel kontrol)", () => {
  const doc = openPdf(new Uint8Array(fs.readFileSync("tests/fixtures/subset-tr.pdf")));
  const line = pageLines(doc, 0).find((l) => l.text.includes("Ödeme"))!;
  const sans = new Uint8Array(fs.readFileSync("src/pdf-engine/fonts/LiberationSans-Regular.ttf"));
  replaceLine(doc, { pageIndex: 0, line, newText: "Düzenlendi: çğıİöşü ÇĞIİÖŞÜ", fontData: sans });
  const re = openPdf(save(doc));
  const pix = re.loadPage(0).toPixmap(mupdf.Matrix.scale(1.5, 1.5), mupdf.ColorSpace.DeviceRGB, false, true);
  fs.mkdirSync("tests/out", { recursive: true });
  fs.writeFileSync("tests/out/subset-edited.png", pix.asPNG());
});
