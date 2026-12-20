# macOS elle duman testi

Otomatik testlerin (birim, Playwright WebKit, CI) kapsamadığı, gerçek bir Mac'te yapılacak kontrol listesi.
Her maddeye ✅/❌ ve not yazın. Mümkünse hem Apple Silicon hem Intel (veya Rosetta ile) deneyin.

Ortam: macOS sürümü ______  Mac: ______  Dosya: `Sıddık PDF_<sürüm>_universal.dmg`

## Kurulum
- [ ] dmg açılır, Applications kısayolu görünür, sürükleyerek kurulur
- [ ] KURULUM-MAC.md adımlarıyla (Yine de Aç / sağ tık→Aç / `xattr`) ilk açılış yapılır
- [ ] `lipo -archs "/Applications/Sıddık PDF.app/Contents/MacOS/app"` → `x86_64 arm64`
- [ ] Menü çubuğunda uygulama adı "Sıddık PDF"; Dock simgesi yuvarlatılmış kare, bulanık değil

## Dosya açma
- [ ] Finder: PDF'e sağ tık → Birlikte Aç → Sıddık PDF (uygulama kapalıyken)
- [ ] Aynısı uygulama açıkken: yeni dosya açılır (kaydedilmemiş değişiklik varsa soru çıkar)
- [ ] PDF'i Dock simgesine bırakma (açık ve kapalıyken)
- [ ] PDF'i pencereye sürükleyip bırakma
- [ ] Çift tıklama (Sıddık PDF varsayılan yapıldıysa)
- [ ] Türkçe adlı dosya: `Çalışma Özeti İş.pdf` açılır, başlıkta doğru görünür
- [ ] Aynı dosyayı iki kez açınca "Son Açılanlar"da **tek** kayıt var (NFC/NFD)

## Klavye (Türkçe Q klavye dahil)
- [ ] ⌘O, ⌘S, ⇧⌘S, ⌘Z, ⇧⌘Z, ⌘F, ⌘G, ⇧⌘G, ⌘+ / ⌘− / ⌘0 menüdekiyle aynı işi yapar ve **iki kez çalışmaz**
- [ ] Metin kutusunda ⌘C / ⌘V / ⌘X / ⌘A / ⌘Z çalışır (belge geri alması karışmaz)
- [ ] Metin düzenlerken ç ğ ı İ ö ş ü ve ölü tuş/Option kombinasyonları doğru yazılır; ⌘↩ ile uygulanır
- [ ] ⌫ ve ⌦ seçili nesneyi/işareti siler

## Pencere ve yaşam döngüsü
- [ ] Kırmızı düğme son pencereyi kapatır, uygulama Dock'ta kalır; Dock simgesine tıklayınca boş pencere açılır
- [ ] ⌘Q çıkar (pencere kapalıyken de)
- [ ] Kaydedilmemiş değişiklik varken ⌘W, ⌘Q, kırmızı düğme, Dock→Çık, **Mac'i kapatma/yeniden başlatma**: Kaydet / Kaydetme / Vazgeç sorulur; Vazgeç çıkışı iptal eder
- [ ] Değişiklik varken başlıkta "— Düzenlendi" görünür, kaydedince kaybolur
- [ ] Pencere boyutu/konumu yeniden açılışta hatırlanır
- [ ] Menü öğeleri bağlama göre pasif/aktif (belge yokken Kaydet pasif)

## Görünüm
- [ ] İki parmak kaydırma ve ivmeli kaydırma doğal; sayfa numarası doğru güncellenir
- [ ] Trackpad kıstırma imlecin altındaki noktaya yakınlaştırır; **sayfanın kendisi (arayüz) büyümez**
- [ ] Retina'da metin keskin; pencereyi harici ekrana (farklı DPI) taşıyınca yeniden keskinleşir
- [ ] Koyu mod açıkken arayüz bozuk görünmez (koyu tema yok, açık tema kalır)

## İşlevler (Windows'takiyle aynı kalite)
- [ ] Metin düzenle, görsel ekle/taşı, sayfa döndür/sil/sırala, vurgula, imza, form, filigran/sayfa no, parola, sıkıştır, not, çizim
- [ ] OCR çalışır (çevrimdışı); Carlito/Caladea yedek yazı tipleri doğru
- [ ] Kaydet → **Önizleme (Preview)** ile aç: düzenlemeler görünür
- [ ] İlk kayıtta yedek `~/Library/Application Support/app.siddikpdf.desktop/backups/` altında oluşur

## Platformlar arası
- [ ] Mac'te düzenlenen PDF Windows'ta açılıp düzenlenir ve tersi

Bilinen doğrulanamamış noktalar (Mac'te özellikle bakın): Dock→Çık'ın `quit-requested` sorusunu tetiklemesi,
sistem kapatmada sorunun çıkması, ⌘+ tuş kombinasyonunun Türkçe klavyede menüyle eşleşmesi.
