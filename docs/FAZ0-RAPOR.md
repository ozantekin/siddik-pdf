# Faz 0 raporu (spike)

## Sonuç
**MuPDF.js yeterli; yedek plana (PyMuPDF sidecar) gerek görünmüyor.** Karar sizin.

## Ne çalıştı (kanıtlı)
- PDF aç → satırı yapısal metinden bul → `Redact` annotation + `applyRedactions(IMAGE_NONE, LINE_ART_NONE, TEXT_REMOVE)` → yeni metni `addFont` (Identity-H, subset) ile yaz → kaydet → yeniden aç.
- 3 fixture'da (subset TrueType, standart-14, iki sütun) testler yeşil (`npm test`): yeni metin çıkarılan metinde var (`çğıİöşü ÇĞIİÖŞÜ`), orijinal metin hem çıkarılan metinde hem ham dosya baytlarında yok.
- Görsel kontrol: vektör çizgi korunuyor, beyaz kutu yok (`tests/out` PNG'si).
- Tarayıcı modunda (Vite) WASM çalışıyor; Tauri Rust kısmı Mac'te derleniyor.
- GitHub Actions: Windows+macOS testleri ve **Windows NSIS kurulum dosyası** (6,3 MB) üretildi: Actions → `windows-installer` artifact.

## Ne çalışmadı / bilinen riskler
- `redact` rect'i stext ile aynı (y aşağı) uzayda; yazma ise PDF uzayında. Döndürülmüş / CropBox'lı sayfalar henüz ele alınmadı (`getTransform()` gerekecek).
- Yazılan metin şimdilik hep Liberation Sans; font eşleyici (§6.4) ve satır içi çoklu span/stil Faz 1.
- Standart-14 Helvetica Türkçe `ğşıİ` içermez; bu yüzden font değişimi kaçınılmaz, kullanıcıya bildirilecek.
- Fixture'lar reportlab ile üretildi, gerçek Word çıktısı değil. Gerçek PDF'lerle test Faz 1 kabulünde.
- Kurulum dosyası gerçek Windows 10/11'de çalıştırılmadı (yalnız CI'da üretildi). 300 sayfa performansı ölçülmedi.
- MuPDF WASM ~10 MB (gzip ~4,8 MB); kurulum boyutuna etkisi küçük.
- İmzasız exe: SmartScreen uyarısı beklenir.

## Önerilen sonraki adım
Onayınızla Faz 1 planı: Worker + Comlink API, viewer, metin modeli/font eşleyici, Playwright E2E.
