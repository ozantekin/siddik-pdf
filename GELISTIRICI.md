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

## Platformlar (Windows + macOS)

Tek kod tabanı. Platform farkları yalnızca `src/platform/` (tarayıcı/Tauri, yollar, diyaloglar) ve `src-tauri/` içindedir; bileşenlerde `isMac` yoktur. Kısayollar `src/shortcuts.ts`, komutlar `src/commands.ts`.

```bash
npm run tauri dev          # her iki platformda geliştirme
npx tauri build --bundles nsis                       # Windows kurulum (.exe)
npx tauri build --bundles dmg                        # macOS, bu Mac'in mimarisi
npx tauri build --target universal-apple-darwin --bundles dmg   # macOS Universal (rustup target add aarch64-apple-darwin x86_64-apple-darwin)
```
- macOS'a özel yapılandırma `src-tauri/tauri.macos.conf.json` (macOS'ta derlerken otomatik birleşir; Windows etkilenmez). Native menü `src-tauri/src/menu.rs`.
- Ad-hoc imza: `signingIdentity "-"`. Apple Developer hesabı/noterlik YOK; kullanıcı adımları `KURULUM-MAC.md`.
- Test: `npm test` (birim), `npx playwright test` (Chromium+WebKit; CI'da macOS ikisini, Windows Chromium'u koşar). Elle Mac kontrolü: `docs/MACOS-TEST.md`.
- Sürüm yayını: `v*` etiketi → CI hem Windows `.exe`'yi hem macOS `.dmg`'yi aynı Release'e yükler.
- Platformlar arası gidiş-dönüş: `tests/roundtrip.test.ts`. Mac fixture'ı depoda (`ROUNDTRIP_WRITE=mac npx vitest run tests/roundtrip` ile yenilenir); Windows CI'da `roundtrip-windows` yapıtı üretilir, indirip `tests/fixtures/roundtrip-windows.pdf` olarak commit'lenirse Mac de onu doğrular.
