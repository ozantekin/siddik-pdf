# Bağımlılık lisansları

| Bağımlılık | Lisans | Not |
|---|---|---|
| mupdf (MuPDF.js, WASM) | AGPL-3.0-or-later | Bu repo da AGPL-3.0; kaynak herkese açık |
| Tauri 2 | MIT / Apache-2.0 | |
| React, Vite, Vitest, Zustand, Comlink | MIT | |
| Liberation Sans/Serif/Mono (yedek fontlar) | SIL OFL 1.1 | `src/pdf-engine/fonts/` |
| Carlito (Calibri uyumlu), 4 stil | SIL OFL 1.1 | `src/pdf-engine/fonts/Carlito-*.ttf`; kaynak: Google Fonts / @expo-google-fonts/carlito 0.4.1 |
| Caladea (Cambria uyumlu), 4 stil | SIL OFL 1.1 | `src/pdf-engine/fonts/Caladea-*.ttf`; kaynak: Google Fonts / @expo-google-fonts/caladea 0.4.2 |
| reportlab (yalnızca fixture üretimi) | BSD | dağıtıma girmez |

## OCR (Faz 3)
| Bileşen | Sürüm | Lisans | Not |
|---|---|---|---|
| tesseract.js | 7.x | Apache-2.0 | OCR istemcisi/worker (public/ocr/worker.min.js) |
| tesseract.js-core | 6.x | Apache-2.0 | Tesseract'ın WASM derlemesi (yalnızca LSTM çekirdekleri, public/ocr/core) |
| @tesseract.js-data/tur | 1.x | MIT (paket) / Apache-2.0 (tessdata_best verisi) | Türkçe eğitimli veri, `4.0.0_best_int` (≈2 MB), public/ocr/lang |

Dosyalar `npm install` sonrasında `scripts/copy-ocr.mjs` ile `public/ocr/` altına kopyalanır (git'e girmez) ve uygulamayla birlikte paketlenir; çalışma anında ağ erişimi gerekmez.

## macOS (yalnızca macOS derlemesi)
| Bileşen | Sürüm | Lisans | Not |
|---|---|---|---|
| tauri-plugin-window-state | 2.x | MIT / Apache-2.0 | Pencere boyutu/konumunu saklar (yalnızca macOS'ta etkin) |
