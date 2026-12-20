# DURUM-3 — Eksik özellikler, dayanıklılık ve ilk açılış: durum tespiti

Tarih: 2026-12-20 · Sürüm: 1.0.0 (+ yayınlanmamış değişiklikler: güncelleme, tanılama, Türkçe harf düzeltmesi)
Yöntem: kod taraması + ölçüm. Bu aşamada kod değişmedi.

Durum anahtarı: ✅ Var ve çalışıyor · 🟡 Var ama eksik/hatalı · ❌ Yok

## 1. Dayanıklılık (§4.1)

| Senaryo | Durum | Not |
|---|---|---|
| Bozuk/hasarlı PDF | 🟡 | MuPDF kendiliğinden onarıp açıyor ama **sarı bilgi şeridi yok**; kullanıcı onarıldığını bilmiyor. Hiç açılamayan dosyada "geçerli bir PDF değil" mesajı çıkıyor (ayrım yok). |
| PDF olmayan dosya | ✅ | "Bu dosya geçerli bir PDF değil." (`engine.open`). |
| Açma parolalı PDF | 🟡 | Parola penceresi ve yanlış parolada tekrar sorma var; parola kaydedilmiyor. **3 deneme sonrası vazgeçme** ve kaydederken "Parola korumasını koru/Kaldır" seçimi doğrulanmadı/eksik (belge parolayı bellekte tutup koruyor). |
| Düzenleme kısıtlamalı PDF (izin bayrakları) | ❌ | İzin bayrakları hiç okunmuyor; kısıtlı belge düzenlenebiliyor. Salt okunur kip ve şerit yok. |
| Taranmış sayfa | 🟡 | OCR var. "Metni Düzenle" kipinde taranmış sayfaya tıklayınca açıklayıcı mesaj yok. Yeni metin kutusu/görsel işlemleri çalışıyor. |
| Düzenlenemeyen metin (Type3, dikey, sağdan sola, ToUnicode'suz) | ❌ | Algılama yok. Bu bloklar şu an normal düzenleniyor ve yedek yazı tipine geçilerek bozulabilir. (Bu oturumda yalnızca "kutucuk" hatası giderildi.) |
| Çok büyük belge (500+ sayfa, 200 MB+) | 🟡 | Sayfalar tembel çiziliyor (300 sayfa/65 MB açılış ≈ 20 ms). **İlerleme/İptal yok**, tile'lı çizim yok. 200 MB+ ve 500+ sayfa ölçülmedi. |
| Dev sayfa / 100 MP görsel | ❌ | Render ölçeği ekranla sınırlı ama sayfa tek parça çiziliyor; A0 + yüksek zoom'da bellek riski. Ölçülmedi. |
| Form/yer imi/bağlantı/açıklama/meta/ek dosya korunumu | 🟡 | Form alanı ve açıklama testleri var (`form.pdf`, not/çizim/işaret testleri). **Yer imi, bağlantı, ek dosya, meta veri için fixture ve test yok.** |
| Dosya kilitli (Windows) | 🟡 | Atomik kayıt var; hata genel bir mesajla gösteriliyor, "başka programda açık" ayrımı yok. Değişiklikler bellekte kalıyor. |
| Salt okunur konum / izin yok | 🟡 | Genel hata mesajı; "Farklı Kaydet" önerisi yok. |
| Disk dolu | 🟡 | Atomik kayıt orijinali koruyor; özel mesaj yok. |
| Bulut klasörü (OneDrive/iCloud) | ❌ | İndirme beklemesi ve senkron çakışması ele alınmadı; test edilmedi. |
| Uzun yol / Türkçe ad | 🟡 | Türkçe ad çalışıyor (test dosyası "sıddık" klasöründe). Windows 260 karakter sınırı denenmedi. |
| Ağ sürücüsü/USB çıkarıldı | 🟡 | Hata mesajı çıkıyor, uygulama ayakta, bellekteki iş korunuyor; "Farklı Kaydet" önerisi yok. |

### Motor güvenliği (§4.2)
- ✅ Worker çökmesi: yeniden başlatılıyor, belge kurtarma dosyasından açılıyor, Türkçe bildirim (bu oturumda eklendi, testli).
- ❌ **İşlem zaman aşımı yok:** takılan bir MuPDF çağrısı Worker'ı süresiz kilitler.
- ❌ WASM bellek eşiği uyarısı yok.

## 2. Undo belleği (§4.3) — ÖLÇÜM

Mevcut tasarım: her işlemden önce **tüm belgenin kaydedilmiş kopyası** (snapshot) bellekte tutuluyor, en çok 50 adım (`HISTORY_LIMIT = 50`).

Ölçüm (Node 24, `PdfEngine`, 300 sayfa, 65 MB, sıkıştırılamaz görseller; her adım bir sayfa döndürme):

| Adım | RSS | Snapshot belleği (arrayBuffers) |
|---|---|---|
| Açılış | 358 MB | — |
| 1 | 534 MB | 186 MB |
| 5 | 922 MB | 372 MB |
| 10 | 1 543 MB | 683 MB |

- **Snapshot boyutu: 62 MB/adım** (≈ belge boyutu). Toplam RSS adım başına **≈ 125 MB** artıyor (snapshot + MuPDF kopyası).
- Tam 50 adım: yalnızca snapshot'lar **≈ 3,1 GB**, toplam süreç ≈ 6 GB → **WebView Worker'ında çökme garantisi** (WebView2/WKWebView tek sekme sınırı yaklaşık 2–4 GB).
- 50 MB'lık belgede **güvenle ≈ 10–15 adım** gidilebilir; sonrası riskli.
- Küçük belgelerde (≤ 2 MB) 50 adım ≈ 100 MB: sorun yok.
- Çıkarım: **bellek bütçesi şart**. 512 MB bütçeyle 62 MB'lık belgede ≈ 8 adım kalır (< 20 hedefi) → §4.3'e göre daha verimli yaklaşım öneriyorum (aşağıda Soru 2).

## 3. Faz 2 (§5)

### Görseller
| Madde | Durum | Not |
|---|---|---|
| PNG/JPEG ekleme (diyalogla) | ✅ | |
| Sürükle-bırak ve panodan yapıştırma ile görsel ekleme | ❌ | Sürükle-bırak yalnızca PDF açıyor; yapıştırma yok. |
| EXIF yönü | ❌ | İşlenmiyor (yan dönmüş fotoğraf riski). |
| Büyük görseli küçültme sorusu | ❌ | |
| Taşı, boyutlandır (köşe tutamacı), 90° döndür, sil, değiştir | ✅ | Tutamaçla boyutlandırma var; **Shift ile serbest oran ve serbest açı yok**. |
| Ön/arka plana al | ❌ | |
| Mevcut PDF görsellerinde taşı/sil/değiştir | ✅ | |
| Saydam PNG | 🟡 | Doğrulanmadı (testsiz). |
| HEIC mesajı / WebP | ❌ | |

### Sayfaları Düzenle
| Madde | Durum | Not |
|---|---|---|
| Küçük resim ızgarası | ✅ | Küçük resim boyutu ayarı yok. |
| Çoklu seçim (tıklama, Shift, Ctrl/⌘) | ✅ | Ctrl/⌘+A doğrulanmadı. |
| Sürükle-bırak sıralama | 🟡 | Var; çoklu seçili sayfaları birlikte taşıma doğrulanmadı. |
| Döndür, sil, boş sayfa, başka PDF'ten sayfa | ✅ | Silme onayı ve "komşu boyut" doğrulanmadı. |
| Çoğalt | ❌ | |
| Ayıkla (seçili/aralık) | ✅ | "Orijinalden sil" seçeneği yok. |
| Böl (her N sayfada / seçimden) | ❌ | |
| PDF'leri Birleştir sihirbazı (liste, sıra) | 🟡 | Yalnızca "sona ekle". Dosya menüsünde yok. |
| Yer imi/bağlantı/form korunumu bu işlemlerden sonra | ❌ | Test yok. |

## 4. Yazdırma (§6)
❌ **Hiç yok** (Ctrl/⌘+P, pencere, izin denetimi). Spike gerekiyor.

## 5. İlk açılış (§7)
| Madde | Durum |
|---|---|
| Boş ekran: "PDF Aç", sürükle-bırak yazısı | 🟡 (yalnızca simge + kısa yazı) |
| Son açılan dosyalar ekranda (küçük resim, tarih) | ❌ (yalnızca Dosya menüsünde isim listesi) |
| 4 adımlık tur, "Tanıtımı Tekrar Göster" | ❌ |
| Araç ipuçları (kısayollu) | 🟡 (çoğu düğmede `title` var, kısayol yok) |
| Metni Düzenle ilk kullanım ipucu | ✅/🟡 (panelde kısa yönerge var; "bir kez" mantığı yok) |

## 6. Bu oturumda ortaya çıkan ek bulgu (Prompt 3'e girebilir)
Metin düzenlerken **iki yana yaslı paragraf sola yaslı çıkıyor ve satır aralığı sıkışıyor**; Verdana/Tahoma gibi gömülü olmayan fontlarda satır sonları kayıyor. Harf bozulması değil, düzen farkı. Düzeltmek "bozmadan düzenleme" hedefiyle uyumlu.

## 7. Plan (onayınızdan sonra, §8 sırası)
1. **Dayanıklılık:** işlem zaman aşımı + Worker yeniden yükleme → undo bütçesi/yeni yaklaşım → kayıt hata mesajları (kilitli, izin, disk, çıkarılan sürücü) → yer imi/bağlantı/ek/meta fixture'ı ve "hiçbir şey kaybolmasın" testleri (+ `qpdf --check`) → izin bayrakları (salt okunur), düzenlenemeyen yazı algılama, onarım şeridi, taranmış sayfa mesajı → fuzz aracı (PR alt kümesi + haftalık tam).
2. **Sayfaları Düzenle** eksikleri → **görsel** eksikleri.
3. **Yazdırma:** spike → rapor → sizin onayınız → uygulama.
4. **İlk açılış.**
5. Beta, `docs/test/` görev önerileri, kararlı sürüm için onayınız.

## 8. Sorular
1. **Beta zamanlaması:** Mevcut çalışma (güncelleme, tanılama, Türkçe harf düzeltmesi) hazır ve testli. Prompt 3 haftalar sürer. Önerim: **bunu şimdi 1.1.0-beta olarak çıkarıp** GitHub'daki güncelleme akışını doğrulamak, Prompt 3'ü ayrı sürümde (1.2.0) yayınlamak. Onaylıyor musunuz?
2. **Undo yaklaşımı (§4.3, uygulamadan önce onay istiyorsunuz):** Önerim **iki aşamalı**: (a) hemen: toplam bellek bütçesi (örn. 400 MB) + en çok 50 adım, bütçe dolunca en eski adımlar düşer; büyük belgede ≈ 6 adım kalır. (b) ardından **artımlı geçmiş**: belge sayfa sayfa değil, MuPDF'in artımlı kaydıyla yalnızca değişen nesneleri saklayan "fark" kayıtları (50 MB belgede adım başına birkaç yüz KB). (b) daha karmaşık ama 50 adım garantisi verir. (a)+(b)'yi mi, yalnızca (a)'yı mı?
3. **`qpdf --check`:** CI'da doğrulama aracı olarak `qpdf` (Apache-2.0) kurulacak (Windows'ta `choco`, Mac'te `brew`; uygulamaya girmez, yalnızca testte). Uygun mu?
4. **Düzen farkı (§6 yukarıda):** Yaslı paragrafın ve satır aralığının korunması Prompt 3 kapsamına eklensin mi?
