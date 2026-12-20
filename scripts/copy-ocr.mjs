// OCR (tesseract.js) çalışma dosyalarını public/ocr altına kopyalar: uygulama tamamen çevrimdışı çalışsın.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const nm = (p) => path.join(root, "node_modules", p);
const out = path.join(root, "public", "ocr");
const files = [
  [nm("tesseract.js/dist/worker.min.js"), "worker.min.js"],
  [nm("tesseract.js-core/tesseract-core-lstm.wasm.js"), "core/tesseract-core-lstm.wasm.js"],
  [nm("tesseract.js-core/tesseract-core-simd-lstm.wasm.js"), "core/tesseract-core-simd-lstm.wasm.js"],
  [nm("tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js"), "core/tesseract-core-relaxedsimd-lstm.wasm.js"],
  [nm("@tesseract.js-data/tur/4.0.0_best_int/tur.traineddata.gz"), "lang/tur.traineddata.gz"],
];
if (!fs.existsSync(nm("tesseract.js"))) process.exit(0); // bağımlılıklar kurulu değil (ör. yalnızca üretim)
for (const [src, dst] of files) {
  const to = path.join(out, dst);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(src, to);
}
console.log("OCR dosyaları public/ocr altına kopyalandı.");
