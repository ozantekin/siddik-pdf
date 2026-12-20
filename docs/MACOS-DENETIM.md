# macOS denetim raporu

Tarih: 2026-12-20 · Denetlenen sürüm: `main` (Faz 3 sonrası) · Makine: macOS 15 (Darwin 24.6), Apple Silicon

Bu rapor **yalnızca inceleme** sonucudur; denetim sırasında kod değiştirilmedi.

## 0. Özet

- Uygulama macOS'ta **derleniyor ve açılıyor** (`npx tauri build --debug --bundles app` → `Siddik PDF.app`, 48 MB, süreç ayakta kaldı). `npm run tauri dev` yerine derlenmiş paketi denedim; pencere içeriğini gözle doğrulayamadım (otomasyon erişimi yok, bkz. §6).
- Vitest (64) ve Playwright Chromium+WebKit (26) testleri bu Mac'te ve CI'daki `macos-latest` işinde geçiyor. Yani **PDF motoru, arayüz mantığı ve WebKit davranışı** büyük ölçüde macOS'a hazır.
- Asıl eksikler **Tauri/macOS kabuğunda**: Finder'dan dosya açma yok, native menü/⌘Q/Dock davranışı yok, kapatırken kaydedilmemiş değişiklik uyarısı çalışmıyor, trackpad pinch yok, `.dmg`/Universal/ad-hoc imza yapılandırması yok.
- İki bulgu **Windows'ta da** hata (K3, K4); düzeltmek Windows davranışını değiştirir, bu yüzden onayınızı bekliyor.

Önem: **K** = kırıcı (özellik çalışmıyor / veri kaybı riski), **Ö** = önemli, **Kz** = kozmetik.

## 1. `tauri dev` / derleme

| Kontrol | Sonuç |
|---|---|
| Rust 1.100, Tauri 2.13 macOS'ta derleniyor | Evet (8 sn artımlı, ilk derleme dakikalar) |
| `.app` paketi üretiliyor | Evet (`bundle.targets` yalnızca `nsis` olduğu için `--bundles app` ile zorladım) |
| Mimari | **yalnızca arm64**, Universal değil |
| İmza | `adhoc, linker-signed`; `Info.plist` imzaya **bağlı değil**, `Sealed Resources=none`. Karantinaya alınmış (indirilmiş) pakette "hasarlı" uyarısına yol açabilir (**Ö**) |
| `LSMinimumSystemVersion` | 10.13 (hedef 12.0) (**Ö**) |
| `LSHandlerRank` | `Default`: kurulunca varsayılan PDF uygulamasını çalmaya aday olur; istenen `Alternate` (**Ö**) |
| Bundle adı | `Siddik PDF.app` (ASCII `productName`), pencere başlığı "Sıddık PDF" (**Kz**) |
| `bundle.identifier` | `app.siddikpdf.desktop` (bkz. Soru 1) |

## 2. Windows'a özgü varsayımlar

| # | Bulgu | Önem | Çözüm |
|---|---|---|---|
| 2.1 | **Dosya açma yalnızca `argv`** (`launch_file` komutu `std::env::args`). macOS'ta Finder "Birlikte Aç", Dock'a bırakma ve çift tıklama `RunEvent::Opened` ile gelir; şu an **hiçbiri çalışmaz**, uygulama boş açılır | **K** | Rust'ta `RunEvent::Opened` yakala, frontend hazır olana dek kuyruğa al, `file-opened` olayıyla ilet; `argv` yolu aynen kalsın, ikisi tek `openFiles` |
| 2.2 | Kısayol dizgeleri: `MOD` (`⌘`/`Ctrl+`) `navigator.platform` ile (eskimiş API ama çalışıyor). Mantık `ctrlKey \|\| metaKey` olduğu için Mac'te **Ctrl+S de tetikler**. Sabit yazılmış `Ctrl+Enter` metni 3 yerde (FormatPanel ×2, tr.json). `⇧⌘Z`, `⌘+/-/0`, `⌫/⌦` zaten çalışıyor | **Ö** | Tek kısayol kaydı + `formatShortcut()`; Mac'te yalnızca `metaKey`, Windows'ta yalnızca `ctrlKey` |
| 2.3 | Yol işleme: `baseName` her iki ayırıcıyı da ele alıyor; geçici dosya `yol.siddik-tmp` hedefle aynı klasörde (aynı birim, `rename` atomik); yedek/kurtarma `BaseDirectory.AppData` ile (macOS: `~/Library/Application Support/<identifier>`) | Sorun yok | — |
| 2.4 | **Son açılanlar** `localStorage`'da ham yol olarak; APFS Türkçe karakterli adları NFD döndürebildiği için `Çalışma.pdf` **iki kez listelenebilir** | **Ö** | Karşılaştırma ve saklamada NFC normalize |
| 2.5 | `fs:scope` = `**`: uygulamanın tüm diske okuma/yazma izni var (Windows'ta da) | **Ö** (güvenlik) | Kapsamı diyalog/Finder ile verilen dosyalara daralt (Soru 3) |
| 2.6 | NSIS'e bağlı kod yok; `tauri.conf.json` `bundle.targets = ["nsis"]`. CI Windows işi `--bundles nsis` ile çağırıyor, yani macOS hedefi eklemek Windows'u etkilemez | Bilgi | `dmg`/`app` ekle |
| 2.7 | `C:\`, `%APPDATA%` gibi sabit yol yok | Sorun yok | — |

## 3. WebView (WKWebView) farkları

| # | Bulgu | Önem |
|---|---|---|
| 3.1 | **File System Access API, `OffscreenCanvas`, `ResizeObserver` kullanılmıyor.** Dosya erişimi Tauri eklentileriyle. `createImageBitmap` (imza yükleme) Safari 15+ destekli | Sorun yok |
| 3.2 | MuPDF WASM Worker içinde (`es` biçimi, en üst düzey `await`) ve OCR WASM'ı Playwright **WebKit** altında geçiyor; yazı tipi dosyaları `?url` ile yükleniyor. Gerçek WKWebView penceresinde gözle doğrulanmadı | Doğrulanacak |
| 3.3 | **Metin düzenleme `contenteditable` değil**, normal `textarea`/`input`: Safari imleç/seçim sorunlarından, yapıştırmada zengin metinden ve Türkçe ölü tuşlardan büyük ölçüde korunuyor. `Enter` ile onaylama `isComposing` kontrolü yapmıyor (Türkçe Q klavyede sorun değil, CJK IME'de olur) | **Kz** |
| 3.4 | **Trackpad pinch zoom yok.** Yakınlaştırma yalnızca düğme/kısayol. WKWebView'de `wheel`+`ctrlKey` ve `gesture*` olayları sayfayı kendi yakınlaştırır; engellenmiyor | **Ö** |
| 3.5 | Retina: `PageView` ölçeği `devicePixelRatio` (üst sınır 4) ile hesaplıyor, bulanıklık beklenmiyor. Pencere başka DPI'lı ekrana taşınınca yeniden çizim tetiklenmiyor | **Kz** |
| 3.6 | **Dosya sürükle-bırak:** Tauri 2'de `dragDropEnabled` varsayılan açık; bu durumda HTML `onDrop` dosya almaz, Tauri kendi `drag-drop` olayını yollar. Şu an `App.tsx` yalnızca `onDrop`/`dataTransfer.files` kullanıyor → **Tauri'de (Windows dahil) büyük olasılıkla çalışmıyor**, yalnızca tarayıcıda çalışıyor. Tarayıcı testi bunu yakalamaz | **K** (Windows'ta da) |
| 3.7 | **Kapatırken kaydedilmemiş değişiklik uyarısı** `beforeunload` ile; Tauri penceresinde bu pencere kapatmayı engellemez ve soru sormaz → ⌘Q/⌘W/kapat düğmesinde **sessiz veri kaybı** | **K** (Windows'ta da) |
| 3.8 | `window.confirm` (açılışta kurtarma sorusu, "kaydedilmemiş" onayı): WKWebView'de Tauri/wry'ın destek durumu gözle doğrulanmadı | Doğrulanacak |
| 3.9 | Sayfa kaydırma, sürükleme (görsel taşıma/boyutlandırma) pointer olaylarıyla; WebKit E2E testleri geçiyor | Sorun yok |

## 4. Tauri yapılandırması

| # | Bulgu | Önem |
|---|---|---|
| 4.1 | `bundle.macOS` bölümü **yok**: `minimumSystemVersion`, `signingIdentity: "-"`, DMG yerleşimi tanımsız | **Ö** |
| 4.2 | `fileAssociations`: `role: Editor` var; `rank` yok (→ `Default`). `Alternate` istenir | **Ö** |
| 4.3 | **Native menü tanımlı değil.** Tauri 2'nin macOS'ta kendiliğinden kurduğu varsayılan menü İngilizcedir ve uygulamanın kendi Geri Al/Yinele'siyle çakışabilir (⌘Z metin kutusunda yerel geri almayı tetikler); ⌘Q/⌘H/⌘W yönetimi yok. Uygulama içi HTML menü Mac'te de görünüyor (çift menü) | **K** |
| 4.4 | Pencere yaşam döngüsü: son pencere kapanınca uygulama çıkar; Dock'ta açık kalma ve "Dock'a tıklayınca yeniden aç" yok. Pencere boyutu/konumu hatırlanmıyor | **Ö** |
| 4.5 | İkonlar: `icon.icns` (277 KB) mevcut ve pakete giriyor. Big Sur "yuvarlatılmış kare" şeklini gözle doğrulamadım | **Kz** |
| 4.6 | Capability: `fs:allow-*` izinleri makul; kapsam geniş (bkz. 2.5). Dialog izni yeterli | Bkz. 2.5 |
| 4.7 | `identifier` ve `productName` platforma özel yapılandırma dosyasıyla (`tauri.macos.conf.json`) ayrı tutulabilir; Windows etkilenmez | Bilgi |

## 5. CI

- `macos-latest` işi birim + Playwright **yalnızca Chromium** koşuyor. **WebKit CI'da koşmuyor** (yalnızca bu Mac'te elle). WKWebView'i en iyi temsil eden test olduğu için macOS işine eklenmeli (**Ö**).
- macOS için Tauri derlemesi, Universal hedef ve `.dmg` CI'da yok; yalnızca Windows NSIS işi var. Etiket yayını yalnızca `.exe` yüklüyor.
- Rust hedefleri `aarch64-apple-darwin` + `x86_64-apple-darwin` eklenmeli; `macos-latest` Apple Silicon olduğundan Intel hedefi çapraz derleme olur (WASM/JS tarafı mimariden bağımsız).

## 6. Denetimde doğrulayamadığım şeyler

- Native pencerenin gözle görünümü, `window.confirm` davranışı, Dock/Finder davranışları, pinch: Bu oturumda bilgisayar-kullanım erişimi yok, AppleScript erişilebilirlik izni reddedildi. §7'deki kontrol listesi bu yüzden sizin Mac'inizde elle yapılacak maddeleri içerecek.
- Intel Mac: yok; Universal ikili ile garanti edilecek.

## 7. Önerilen sıra (onaydan sonra)

1. **Çekirdek (Windows'a dokunmadan):** `platform/` altında kısayol kaydı + `formatShortcut`, yol NFC normalizasyonu, birleşik `openFiles`, Rust `RunEvent::Opened` + kuyruk. Birim testleri.
2. **Kabuk:** `tauri.macos.conf.json` (identifier/ad/min sürüm/ad-hoc imza/DMG), native menü (yalnız macOS), yaşam döngüsü, kapatma onayı, pencere durumu.
3. **Dokunma/ekran:** pinch zoom, DPI değişiminde yeniden çizim.
4. **CI ve dağıtım:** WebKit'i macOS işine ekle, Universal `.dmg`, Release'e yükleme, `KURULUM-MAC.md`, `MACOS-TEST.md`, `GELISTIRICI.md`.
5. **Windows'ı etkileyen düzeltmeler** (3.6, 3.7, 2.5): onayınıza göre, ayrı commit'lerle.
