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

## Güncelleme imza anahtarı (BİR KEZ yapılır)

> ## ⛔ ANAHTARI YEDEKLEYİN — KAYBEDERSENİZ KULLANICILAR YENİDEN ELLE KURMAK ZORUNDA KALIR
> Güncellemeler bir imza anahtarıyla imzalanır; program yalnızca bu anahtara uyan güncellemeyi kabul eder.
> **Anahtar dosyasını veya parolasını kaybederseniz** yeni güncelleme çıkaramazsınız: tüm kullanıcılar programı silip yeniden elle kurmak zorunda kalır.
> Anahtar dosyasını ve parolasını **iki ayrı güvenli yere** (parola yöneticisi + USB bellek gibi) yedekleyin. **Asla** GitHub'a, e-postaya veya sohbete koymayın.

1. Terminalde (parola sorar; unutmayacağınız ama tahmin edilmeyecek bir parola seçin):
   ```bash
   npm run tauri signer generate -- -w ~/siddik-guncelleme.key
   ```
   İki dosya oluşur: `~/siddik-guncelleme.key` (**gizli**) ve `~/siddik-guncelleme.key.pub` (genel).
2. **Genel anahtarı** (`.pub` dosyasının içeriği) `src-tauri/tauri.conf.json` içinde `plugins.updater.pubkey` değerine yapıştırın ve commit'leyin (genel anahtar gizli değildir).
3. GitHub'da depo → **Settings → Secrets and variables → Actions → New repository secret**:
   - `TAURI_SIGNING_PRIVATE_KEY` → `~/siddik-guncelleme.key` **dosyasının içeriğinin tamamı**
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` → seçtiğiniz parola
4. Anahtarı yedekleyin (yukarıdaki uyarı). Dosyayı depo klasörüne koymayın; `.gitignore` yine de `*.key` dosyalarını dışarıda tutar.

Anahtar yoksa ya da `pubkey` yer tutucuyken etiket atılırsa sürüm derlemesi **bilerek** kırmızı olur ve nedenini yazar.

## Güncelleme nasıl çalışır?

- Program, açılıştan 10 sn sonra (günde en fazla bir kez) `https://github.com/ozantekin/siddik-pdf/releases/latest/download/latest.json` dosyasına düz bir GET atar. Başka yere bağlanmaz (Rust'ta ana makine izin listesi: `src-tauri/src/update.rs`; WebView'de CSP `connect-src` dış adres içermez; ikisi de testli).
- `latest/download` bağlantısı **ön sürümleri (beta) göstermez**.
- Yeni sürümde köşe bildirimi: **Şimdi Güncelle** → indirir, imzayı doğrular → **Yeniden Başlat ve Kur** onayı → kurar. İmza geçersizse kurmaz, günlüğe yazar.
- Windows: NSIS "passive", kullanıcı başına kurulum (yönetici izni gerekmez). Mac: uygulama yerinde değişir; **Uygulamalar** dışındaysa taşıması söylenir.
- Yalnızca debug derlemesinde `SIDDIK_UPDATE_ENDPOINT=http://127.0.0.1:8123/latest.json` ile sahte sunucu kullanılabilir; yayın derlemesi bunu yok sayar. Test: `docs/GUNCELLEME-TEST.md`.

## Ayda bir yapılacak bakım (10 dakika)

1. GitHub → **Pull requests**: Dependabot'un açtığı `bağımlılık` etiketli PR'ları açın (npm, cargo, actions için en çok üç).
2. Her PR'da **Checks** yeşil mi bakın. Yeşilse **Merge**; kırmızıysa merge etmeyin, PR bağlantısını bana (Claude'a) verin.
3. **Security → Dependabot alerts** ve **Actions → güvenlik** (haftalık `npm audit` + `cargo audit`): kırmızı varsa bildirin.
4. Birleştirdikten sonra `npm run release:beta` ile deneme sürümü çıkarın, dosyaların geldiğini görün; sorun yoksa `release:patch`.
5. Büyük sürüm atlamaları (`mupdf`, `@tauri-apps/*`, `react`) otomatik gelmez; gerekirse test ederek yapılır.
6. **Bir kez:** depo → **Settings → Code security** → *Dependabot alerts* ve *Dependabot security updates* → **Enable**.

Lisans: `npm run licenses:check`, izin listesi (MIT, Apache-2.0, BSD, ISC, MPL-2.0, OFL-1.1, Zlib, Unicode, AGPL-3.0, 0BSD, CC0) dışı bir lisans görürse CI'ı kırar; listeyi yalnızca bilerek genişletin (`scripts/notices.mjs`). `THIRD_PARTY_NOTICES.txt` her derlemede üretilir ve Hakkında penceresinde gösterilir.

## Sorun kayıtları

Program yerel günlük tutar (en çok ~5 MB, dönen dosyalar). Yardım → "Sorun Kaydı Klasörünü Aç" ile açılır. İçinde belge metni, tam dosya yolu veya kullanıcı adı **olmaz** (birim testli). Kullanıcı **Yardım → Sorun Bildir…** ile zip'leyip size gönderebilir; hiçbir şey otomatik gönderilmez.
