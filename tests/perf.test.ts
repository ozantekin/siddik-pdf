import { expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "../src/pdf-engine/engine";

it("300 sayfa: açılış + ilk sayfa < 3 sn", () => {
  const data = new Uint8Array(fs.readFileSync("tests/fixtures/big-300.pdf"));
  const e = new PdfEngine(async () => new Uint8Array());
  const t0 = performance.now();
  e.open(data);
  e.renderPage(0, 1.5);
  const sizes = e.allPageSizes();
  const ms = performance.now() - t0;
  console.log(`açılış+ilk sayfa+boyutlar: ${ms.toFixed(0)} ms, ${sizes.length} sayfa`);
  expect(sizes.length).toBe(300);
  expect(ms).toBeLessThan(3000);
});
