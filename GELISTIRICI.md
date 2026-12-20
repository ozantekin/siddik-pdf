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
- Platformlar arası gidiş-dönüş: `tests/roundtrip.test.ts`. Mac fixture'ı depoda (`ROUNDTRIP_WRITE=mac npx vitest run tests/roundtrip` ile yenilenir); Windows CI'da `roundtrip-windows` yapıtı üretilir, indirip `tests/fixtures/roundtrip-windows.pdf` olarak commit'lenirse Mac de onu doğrular.

## Yeni sürüm nasıl çıkarılır?

1. Yapılan değişiklikleri `CHANGELOG.md` içindeki `## [Yayınlanmamış]` başlığının altına, kullanıcı dilinde madde madde yazın ve commit'leyin.
2. `main` dalında olduğunuzdan ve her şeyin push'landığından emin olun.
3. Aşağıdan uygun komutu çalıştırın (terminalde, onay sorar):
4. `e` yazın. Komut sürümü artırır, commit ve etiket atıp GitHub'a gönderir.
5. Yazdırdığı Actions bağlantısından derlemeyi izleyin (~15 dk). Bitince Releases sayfasında yeni sürüm görünür; README'deki düğmeler otomatik yenisini indirir.

| Ne değişti? | Komut | Örnek |
|---|---|---|
| Sadece hata düzeltildi | `npm run release:patch` | 1.0.0 → 1.0.1 |
| Yeni özellik eklendi | `npm run release:minor` | 1.0.1 → 1.1.0 |
| Büyük, her şeyi değiştiren yenilik | `npm run release:major` | 1.1.0 → 2.0.0 |
| Yayına vermeden denemek istiyorum | `npm run release:beta` | 1.1.0 → 1.1.1-beta.0 |

Deneme (`-beta`) sürümleri "ön sürüm" olarak işaretlenir; README'deki düğmeleri **etkilemez**. Denemeden sonra `release:patch` (veya minor/major) ile kararlı sürüme geçilir.
Sürüm numarasının tek kaynağı `package.json`'dur (`tauri.conf.json` onu okur, `Cargo.toml` betikle eşitlenir). Elle düzenlemeyin.
Dosya adları: `SiddikPDF-<sürüm>-Windows.exe`, `SiddikPDF-Windows.exe` (sabit), `SiddikPDF-<sürüm>-Mac.dmg`, `SiddikPDF-Mac.dmg` (sabit), `SHA256SUMS.txt`.
