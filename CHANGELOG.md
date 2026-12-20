# Sürüm notları

Bu dosya [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) biçimindedir ve [Semantik Sürümleme](https://semver.org/lang/tr/) kullanır.
Sıddık PDF'i kullananlar için yazılmıştır: ne değişti, sade dille.

## [Yayınlanmamış]

## [1.1.0] - 2026-12-20

### Eklendi (yazdırma, ilk açılış ve dayanıklılık)
- Yazdırma: Dosya → Yazdır… (Ctrl/⌘+P), sayfa aralığı, kâğıda sığdır, 300 DPI. Belge sahibi yazdırmayı yasaklamışsa kapalı.
- Karşılama ekranı ve 4 adımlık tanıtım (Yardım → Tanıtımı Tekrar Göster).
- Görsel: panodan yapıştır, sürükle-bırak, telefon fotoğraflarının yönü (EXIF), WebP/HEIC için açıklayıcı mesaj.
- Sayfaları Düzenle: çoğalt, Ctrl/⌘+A ile tümünü seç.
- Düzenlemeye izin vermeyen belge salt okunur açılır; onarılarak açılan dosya şeritle bildirilir.
- Kayıt hataları (dosya açık, disk dolu, izin yok, sürücü çıkarıldı) için anlaşılır mesajlar.

### Düzeltildi (dayanıklılık)
- Sayfa sırasını değiştirmek PDF'in ek dosyalarını siliyordu.
- Takılan bir işlem artık programı kilitlemez; çalışmanız korunur.

### Düzeltildi
- "Metni Düzenle" ile bazı belgelerde ö, ü, ı gibi Türkçe harfler kutucuğa (▯) dönüşüyordu; düzeltildi. Artık belgenin kendi yazı tipi bu harflerle birlikte doğru kullanılıyor.

### Eklendi
- Otomatik güncelleme: yeni sürüm çıkınca köşede "Yeni sürüm hazır" bildirimi görünür; siz onaylamadan kurulmaz. **Yardım → Güncellemeleri Denetle** ve **Ayarlar**'dan kapatma seçeneği var.
- **Yardım → Sorun Bildir…**: masaüstünde zip paketi hazırlar (belge içeriği yok); geliştiriciye WhatsApp/e-postayla gönderilir.
- **Hakkında** penceresi ve açık kaynak lisansları listesi.
- Program beklenmedik bir hata verirse kapanmaz; çalışmanız kurtarılır ve "Sorun Bildir" önerilir.
- Mac'te dmg penceresi: simgeler ve ok yerli yerinde, Türkçe yönerge.

### Değişti
- Program artık yalnızca yeni sürüm olup olmadığına bakmak için GitHub'a bağlanır (kapatılabilir). Belgeleriniz ve bilgileriniz hiçbir yere gönderilmez.
- Not: Bu özellikten önceki sürümlerden gelenler yeni sürümü bir kez elle kurmalıdır.

## [1.0.0] - 2026-12-20

### Eklendi
- Mac desteği: Apple Silicon ve Intel'li Mac'ler için tek indirme dosyası.
- PDF'e yapışkan not, serbest çizim, vurgulama ve imza ekleme.
- Form doldurma, filigran ve sayfa numarası ekleme.
- PDF'e parola koyma, parolalı PDF açma.
- Dosya boyutunu küçültme (sıkıştırma).
- Taranmış sayfalarda yazıyı tanıma (OCR, internetsiz, Türkçe).
- Calibri ve Cambria ile yazılmış belgelerde yazı tipi uyumu.

### Değişti
- Pencereyi kapatırken kaydedilmemiş değişiklik varsa artık "Kaydet / Kaydetme / Vazgeç" sorulur.
- Dosyayı pencereye sürükleyip bırakma artık masaüstü uygulamasında da çalışır.

### Düzeltildi
- Değişiklik yapılmış bir belgeyi kapatınca değişikliklerin sessizce kaybolması.
