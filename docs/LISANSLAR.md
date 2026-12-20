# Bağımlılık lisansları

| Bağımlılık | Lisans | Not |
|---|---|---|
| mupdf (MuPDF.js, WASM) | AGPL-3.0-or-later | Bu repo da AGPL-3.0; kaynak herkese açık |
| Tauri 2 | MIT / Apache-2.0 | |
| React, Vite, Vitest, Zustand, Comlink | MIT | |
| Liberation Sans/Serif (yedek fontlar) | SIL OFL 1.1 | `src/pdf-engine/fonts/` |
| reportlab (yalnızca fixture üretimi) | BSD | dağıtıma girmez |

## OCR (Faz 3)
| Bileşen | Sürüm | Lisans | Not |
|---|---|---|---|
| tesseract.js | 7.x | Apache-2.0 | OCR istemcisi/worker (public/ocr/worker.min.js) |
| tesseract.js-core | 6.x | Apache-2.0 | Tesseract'ın WASM derlemesi (yalnızca LSTM çekirdekleri, public/ocr/core) |
| @tesseract.js-data/tur | 1.x | MIT (paket) / Apache-2.0 (tessdata_best verisi) | Türkçe eğitimli veri, `4.0.0_best_int` (≈2 MB), public/ocr/lang |

Dosyalar `npm install` sonrasında `scripts/copy-ocr.mjs` ile `public/ocr/` altına kopyalanır (git'e girmez) ve uygulamayla birlikte paketlenir; çalışma anında ağ erişimi gerekmez.
