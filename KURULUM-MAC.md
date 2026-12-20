# Sıddık PDF — Mac kurulumu

Uygulama ücretsizdir ve Apple'ın ücretli geliştirici programına dahil **değildir**. Bu yüzden macOS ilk açılışta
"doğrulanamadı" uyarısı verir. Bu normaldir; aşağıdaki adımlar bir kez yapılır.

Gereksinim: macOS 12 (Monterey) veya yenisi, Apple Silicon (M1/M2/M3/M4) ya da Intel. Tek `universal` dosya ikisinde de çalışır.

## 1. Yükleme
1. [README](README.md)'deki **Mac için İndir** düğmesiyle indirdiğiniz `SiddikPDF-Mac.dmg` dosyasına çift tıklayın.
2. Açılan pencerede **Sıddık PDF** simgesini **Applications (Uygulamalar)** klasörüne sürükleyin.
3. Pencereyi kapatın, masaüstündeki disk simgesine sağ tıklayıp "Çıkar" deyin.

## 2. İlk açılış (uyarıyı aşma)
Uyarıda **Çöp Sepeti'ne Taşı**'ya basmayın; **Bitti**'ye basın.

**macOS 15 (Sequoia) ve sonrası**
1. Uygulamalar'dan **Sıddık PDF**'e çift tıklayın. "Açılamadı / doğrulanamadı" uyarısı çıkar → **Bitti** deyin.
2. **Sistem Ayarları → Gizlilik ve Güvenlik**'i açın, aşağı inin.
3. "Sıddık PDF engellendi" satırındaki **Yine de Aç** düğmesine basın, parolanızı/Touch ID'yi girin, tekrar **Aç** deyin.

**macOS 14 (Sonoma) ve öncesi**
1. Uygulamalar'da **Sıddık PDF**'e **sağ tıklayın (veya Control+tıklayın) → Aç**.
2. Çıkan uyarıda yine **Aç** deyin.

**Olmazsa (Terminal ile)** — Terminal'i açıp tek satır yapıştırın:
```bash
xattr -dr com.apple.quarantine "/Applications/Sıddık PDF.app"
```

> Güncelleme yaptığınızda (yeni dmg'yi eskisinin üstüne sürükleyince) bu adımlar yeniden gerekebilir.

## 3. PDF'leri bununla açmak
Finder'da bir PDF'e sağ tıklayın → **Birlikte Aç → Sıddık PDF**. Varsayılan yapmak için dosyaya
**Komut+I** → "Birlikte aç" → Sıddık PDF → **Tümünü Değiştir**. (Uygulama kendini varsayılan yapmaz; Önizleme kalır.)

## 4. Güncelleme ve veriler
- Güncelleme elle yapılır: yeni dmg'yi açıp eski uygulamanın üstüne sürükleyin ("Değiştir").
- Kaydedilmemiş çalışma kurtarma kopyaları ve ilk kayıttaki yedekler
  `~/Library/Application Support/app.siddikpdf.desktop/` altında tutulur. Uygulamayı silseniz de bu klasör kalır.
- Hiçbir veri ağa gönderilmez; uygulama tamamen çevrimdışıdır.

## 5. Kaldırma
Uygulamalar'dan **Sıddık PDF**'i Çöp Kutusu'na atın. İsterseniz yukarıdaki veri klasörünü de silin.

Uyarı ekranı: [mac-uyari.png](docs/images/mac-uyari.png) · Ekran görüntüleri: [Uygulamalar'a sürükle](docs/images/mac-surukle.png) · [Yine de Aç](docs/images/mac-yine-de-ac.png)
