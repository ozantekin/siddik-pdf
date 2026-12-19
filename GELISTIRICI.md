# Geliştirici notları

Gereksinimler: Node 22 LTS, Rust (rustup), Xcode CLT.

```bash
npm ci
npm test                 # Vitest: motor, font eşleyici, Türkçe, 300 sayfa performansı
npx playwright install chromium webkit
npx playwright test      # E2E (tarayıcı modu: Chromium + WebKit)
npm run dev:browser      # tarayıcı modu (localhost:5173)
npm run tauri dev        # native pencere
python scripts/make-fixtures.py   # fixture'ları yeniden üret (reportlab gerekir)
```

Release: `git tag v0.1.0 && git push --tags` → GitHub Actions NSIS `.exe`'yi Releases'a yükler.

Mimari: UI yalnızca `src/pdf-engine/api.ts` üzerinden konuşur (Worker + Comlink). Platform farkları `src/platform/`. WASM belleği görünümü (`asUint8Array`) mutlaka `.slice()` ile kopyalanmalı (aksi halde geri al bozulur).
