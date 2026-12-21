# Durum Raporu 4 — Faz 3 Ek Özellikler (Prompt 4, §11.1)

Tarih: 2026-12-21 · Sürüm: 1.1.2 · Yöntem: kod ve test dosyalarının incelenmesi (uygulama bu rapor için yeniden çalıştırılmadı).

## Genel tablo

Prompt 4'teki yedi modülün **temel sürümleri Faz 2'de zaten yapıldı ve 1.0.0'dan beri yayında**. Eksik olan, Prompt 4'ün istediği derinlik: ek seçenekler, standart annotation türleri, "kalıcı hale getir" akışı, PDF.js ile karşılaştırma ve kullanıcı test görevleri. Bu yüzden iş "sıfırdan modül yazmak" değil, "var olanı belirtime çıkarmak".

Ortak eksikler (tüm modüller için):

| Eksik | Durum |
|---|---|
| `src/config/features.ts` özellik bayrakları | Yok. Şu an her şey doğrudan açık. |
| Ayarlar → "Adınız" (işaretleme yazarı) | Yok. |
| "Kalıcı hale getir" (flatten) seçeneği | Yok (yalnızca imza/damga zaten sayfaya yazılıyor). |
| PDF.js ile render karşılaştırması | Yok (yalnızca MuPDF render testi var). |
| `docs/test/` kullanıcı test görevleri | Yok. |
| Görsel regresyon (piksel karşılaştırması) | Kısmen: `render-fidelity.test.ts`; modül başına yok. |

## Modül modül

| # | Modül | Şu an var | Eksik | MuPDF.js'in sağladığı | Zorluk |
|---|---|---|---|---|---|
| 1 | İmza | Çizerek ve görselden imza; kayıtlı imzalar (en çok 6); yerleştir/taşı/boyutlandır; açık arka planı saydam yapma (sabit eşik) | Yazı tipiyle imza (OFL el yazısı fontu pakette yok); eşik kaydırıcısı, kırpma, eğiklik; paraf; tarih ekleme; "tüm sayfalara paraf"; kayıt `localStorage`'da, `appDataDir`'de değil; e-İmza uyarı notu | Görsel ekleme (var) | Orta |
| 2 | İşaretleme | Highlight / Underline / StrikeOut (4 renk); yapışkan not; serbest çizim (Ink); mevcut annotation'lar çiziliyor | FreeText yorum kutusu; şekiller (dikdörtgen, elips, çizgi, ok); yorumlar paneli; seçme/taşıma/renk değiştirme; yazar adı; dışarıdan gelenleri düzenleme | Annotation API'si (Square, Circle, Line, FreeText vb.) doğrudan var | Orta |
| 3 | Form doldurma | AcroForm algılama; metin, onay, radyo, açılır liste, liste kutusu; değer kaydı | Şerit mesajı; Tab sırası; maksimum uzunluk/sayısal; Türkçe için görünüm akışını yenileme doğrulaması; Formu Temizle/Düzleştir; ✓/✗ damgaları; XFA algılama + salt okunur; imza alanı gösterimi | Widget API'si ve görünüm akışı üretimi var | Orta |
| 4 | Filigran / numara / üst-alt bilgi | Metin filigranı (boyut, açı, opaklık, renk); sayfa numarası (biçim, konum, başlangıç, ilk sayfayı atla); sayfa aralığı | Görsel filigran; ön/arka seçimi; üst/alt bilgi (sol-orta-sağ, `{sayfa}` vb.); **sonradan kaldırma** (öğeler işaretli değil → Optional Content Group gerekir); ayarları hatırlama; karışık yön/boyut testi | Düşük seviyeli PDF nesne API'si var; OCG elle kurulur | Orta–Büyük (kaldırma kısmı) |
| 5 | Parola | AES-256 ile açma parolası; çıktı ayrı dosya | İki kez girme/güç göstergesi (kısmen); sahip parolası ve izin kısıtları (şu an açma = sahip parolası aynı); parola kaldırma akışı; "unutursanız" uyarısı kontrolü; log/paket testi | Şifreleme seçenekleri `saveToBuffer`'da var | Küçük–Orta |
| 6 | Dosya küçültme | 3 seviye (Küçük / Dengeli / Yüksek kalite), görsel yeniden örnekleme + JPEG; öncesi/sonrası boyut | Seviye adları ve DPI/kalite değerleri belirtimle farklı (Hafif/Dengeli/Güçlü; 150 DPI/80, 100 DPI/65); "%5 altı kazanç" uyarısı; yinelenen görsel/font birleştirme; qpdf doğrulaması (Linux CI'da var) | `garbage`, `compress` var; yeniden örnekleme bizde | Küçük |
| 7 | OCR | Tesseract.js, Türkçe, çevrimdışı paketli (13 MB); görünmez metin katmanı (7a); sayfa seçimi/ilerleme/iptal | Ön işleme (deskew, ikilileştirme, 300 DPI); `fast`/`best` karşılaştırması; şeritte öneri; doğruluk ölçümü (%95 hedefi); 7b (taranmış metni düzenleme) hiç yok | Yok (Tesseract ayrı) | 7a cilası: Orta · 7b: Büyük |

## Önerilen sıra

1. **İşaretleme (Modül 2)**: en büyük açık (şekiller, FreeText, yorumlar paneli, yazar adı); MuPDF doğrudan destekliyor.
2. **İmza (Modül 1)**: günlük kullanım; paraf ve eşik ayarı değerli.
3. **Form (Modül 3)**: temel var; düzleştir/temizle/XFA güvenliği küçük işler.
4. **Filigran + üst/alt bilgi (Modül 4)**: "kaldırılabilir olsun" şartı tasarım kararı gerektirir.
5. **Parola (5)** ve **Küçültme (6)**: küçük cilalar, en sona veya araya.
6. **OCR (7)**: ön koşul gereği onay beklenir.

## Sorular

1. Sıddık abi taranmış belgelerle sık çalışıyor mu? (OCR 7a cilası ve 7b'nin öne alınıp alınmayacağını belirler.)
2. Sırayı yukarıdaki gibi (İşaretleme → İmza → Form → Filigran → Parola/Küçültme) onaylıyor musunuz?
3. Zaten yayında olan özellikleri (örneğin imza, filigran) "özellik bayrağı arkasına" alıp yalnızca yeni yetenekleri bayrakla mı yayınlayalım? Mevcut kullanıcıların elinden bir şey alınmasın diye önerim: **mevcut davranış açık kalsın, yalnızca yeni eklenen parçalar bayrakla gizlensin**.
4. Küçültme seviyelerini belirtimdeki adlara (Hafif/Dengeli/Güçlü) çevirelim mi? (Mevcut adlar/değerler değişir.)
5. Kayıtlı imzaları `localStorage`'dan Tauri `appDataDir`'e taşıyalım mı? (Güvenlik açısından önerilir; mevcut imzalar otomatik taşınır.)
