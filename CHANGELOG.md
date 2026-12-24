# Sürüm notları

Bu dosya [Keep a Changelog](https://keepachangelog.com/tr/1.1.0/) biçimindedir ve [Semantik Sürümleme](https://semver.org/lang/tr/) kullanır.
Sıddık PDF'i kullananlar için yazılmıştır: ne değişti, sade dille.

## [Yayınlanmamış]

## [1.3.0] - 2026-12-24

### Düzeltildi
- "Metni Düzenle"de bir yazıya tıklayınca sayfanın üstündeki çapraz filigran açılıyordu; artık tıklanan yazı açılıyor.
- Filigranlı belgelerde bir yazı değiştirilince filigranın harfleri siliniyordu.
- Daha önce bu programla kaydedilmiş bir belge yeniden düzenlenince başka yazılar (ör. bir tarih) bozulabiliyordu.
- Bazı belgelerde eklenen yazı ya da görsel ters ve yanlış yere geliyordu.
- Sık satırlı tablolarda bir hücre değiştirilince komşu satır silinebiliyordu.
- Tek satırı vurgulamak sayfanın başka yerlerini de boyayabiliyordu.
- Yazı kutusu açıkken Kaydet'e basmak ya da başka dosya açmak yazılanı kaybettirebiliyordu.
- Çok uzun dosya adlarında kayıt, yedek ve kurtarma başarısız olabiliyordu; uzun adlar artık ekranda taşmıyor, tamamı üzerine gelince görünüyor.

### Değişti
- Düzenlemek için yazıya bir kez tıklamak yeterli; boş yere tıklayınca değişiklik uygulanır. Taşımak veya silmek için Shift + tık.
- Belgeyi okurken bir yazıya çift tıklamak doğrudan onu düzenlemeye açar.
- Kaydedilmemiş değişiklik varken "Kaydet" düğmesi mavi görünür.
- Yazı kutusu yazdıkça genişler; yazı yandaki yazının üstüne taşıyorsa uyarılır. Kutunun yanında "Vazgeç" ve "Bu yazıyı sil" düğmeleri var.
- "Belgenin yazı tipi" seçeneği listede açıkça görünüyor.

## [1.2.1] - 2026-12-21

### Değişti
- Programın adı "Sıddık PDF" yerine **Tekin PDF** oldu (pencere başlığı, indirme dosyaları, belgeler). Belgeleriniz, imzalarınız ve ayarlarınız aynen korunur.
- Eski sürümlerle eklenmiş filigran ve üst/alt bilgi katmanları yeni sürümde de tanınır ve kaldırılabilir.

## [1.2.0] - 2026-12-21

### Eklendi
- OCR: taramayı tanımadan önce otomatik eğiklik düzeltme ve gölge/leke temizliği (açıp kapatılabilir). Bozuk taramalarda tanıma belirgin biçimde iyileşti.
- Taranmış belgelerde metin değiştirme: "İşaretle → Taranmış metni değiştir" ile seçilen yer sayfa renginde örtülür, yerine yeni metin yazılır (geri alınabilir).
- İşaretleme araçları genişledi: dikdörtgen, elips, çizgi, ok ve sayfada görünür metin kutusu yorumu (kalınlık, renk, dolgu seçilebilir).
- Yorumlar paneli: tüm işaretlemeler (başka programlardan eklenenler dahil) tür, sayfa, yazar, tarih ve metinle listelenir; süzülür, aranır, tıklayınca ilgili yere gider, silinir.
- İşaretlemeler seçilip taşınır, rengi değiştirilir, silinir; hepsi geri alınabilir.
- Ayarlar: yorumlarda yazar adı (ilk kullanımda bir kez sorulur, boş bırakılabilir).
- "Kalıcı hale getir": işaretlemeleri sayfaya işler (onay ister, geri alınabilir).
- İmza: yazı tipiyle (3 el yazısı seçeneği, Türkçe harfler tam) imza oluşturma, kalem kalınlığı, yumuşatılmış çizim.
- İmza: fotoğraf/taramadan imzada arka plan temizliği kaydırıcısı, eğiklik düzeltme (otomatik ve elle), kırpma ve önizleme.
- Paraf: ayrı kaydedilir, tek tıkla tüm sayfaların sağ alt köşesine eklenir (ilk sayfa hariç seçeneği), tek adımda geri alınır.
- İmzanın altına tarih ekleme seçeneği.
- En fazla 5 imza saklanır; imzalar artık uygulamanın veri klasöründe tutulur (eski kayıtlar otomatik taşınır).
- İmza penceresinde bir kez "bu görüntü e-İmza değildir" notu.
- Form: "Bu formda N doldurulabilir alan var" bilgisi, üstten alta/soldan sağa Tab sırası.
- Form: "Formu temizle" ve "Formu düzleştir" (ikisi de onay ister, geri alınabilir).
- Form: alanı olmayan düz formlara ✓ ve ✗ işareti koyma.
- Form: imza alanları yalnızca görüntülenir (bilgi notuyla); XFA biçimli formlar uyarıyla salt okunur açılır.
- Filigran: görsel (logo vb.) filigran, saydamlık/açı/boyut, "metnin önünde/arkasında" seçimi.
- Üst ve alt bilgi: sol/orta/sağ alanlar; {sayfa} {toplam} {tarih} {dosyaadı} değişkenleri; ilk sayfayı atlama ve başlangıç numarası.
- Eklenen filigran ve üst/alt bilgiyi sonradan kaldırma (yalnızca Sıddık PDF'in eklediği; geri alınabilir). Adobe'de katman olarak görünür.
- Filigran ve üst/alt bilgi ayarları hatırlanır.
- Parola: açma parolası ve sahip parolası ayrı ayrı; izinler (yazdırma, kopyalama, düzenleme, not/işaretleme, form doldurma) tek tek kapatılabilir (AES-256).
- İzin kısıtlı bir belge sahip parolası olmadan açıldığında koruma değiştirilemez/kaldırılamaz (izinler aşılmaz); sahip parolasıyla açılırsa değiştirilir veya kaldırılır.
- Kısıtlı belge yeniden kaydedilince kısıtları sürer; "Parola" düğmesi salt okunur belgelerde de bilgi verir.
- Küçültme: seviyeler yeniden adlandırıldı: Hafif, Dengeli, Güçlü. Görseller artık sayfada görüntülendiği boyuta göre hedef çözünürlüğe (≈220 / 150 / 100 DPI) indirilir.
- Küçültme: birebir aynı görseller tek kopyaya birleştirilir; tahmin satırı kaç görselin küçüldüğünü ve kaç kopyanın birleştiğini söyler.
- Küçültme: kazanç %5'ten azsa uyarı ve onay istenir; hiç kazanç yoksa belge değiştirilmez.
- Araç çubuğundaki "Vurgula" düğmesi "İşaretle" oldu.

### Düzeltildi
- Yumuşak kenarlı (saydam) görseller, örneğin logolar, taşınınca/öne-arkaya alınınca arkasında gri dikdörtgen oluşuyordu. Görsel artık belgedeki orijinal haliyle (maskesiyle) yeniden yerleştiriliyor.

## [1.1.2] - 2026-12-21
### Düzeltildi
- Tablo satırları artık hücre hücre düzenlenir: önceden bir satırdaki tüm hücreler tek metin kutusunda alt alta (0, 9, 36 …) geliyor ve düzenleme tabloyu bozuyordu.
- Değiştirdiğiniz rakam/yazı, belgenin kendi gömülü yazı tipiyle yazılır. Her rakamı ayrı yazı tipi alt kümesinde tutan belgelerde de (ör. Word/Calibri çıktıları) görünüm aynı kalır. Gömülü yazı tipinde karşılığı olmayan harfte (ör. Ü) yedek yazı tipi (Carlito/Caladea) kullanılır ve bu size bildirilir.
- Yanlış yazı tipi nesnesi seçilince harfler arası açılma ve eksik harf oluyordu; aday yazı tipi sayfadaki gerçek glif genişlikleriyle doğrulanır.
- Ortalı veya sağa yaslı çok satırlı başlıklar düzenlenince hizası bozuluyordu.
- Dar hücrede yazı tipi biraz geniş çıkınca son kelime gereksiz yeni satıra kayıyordu.
- Sayfanın önceki içeriğinden kalan karakter aralığı/yatay ölçek ayarları eklenen metne sızmıyor.
- Çok sayıda düzenleme/geri alma/önizlemeden sonra "bellek yetersiz" hatası: kullanılmayan WASM nesneleri artık hemen serbest bırakılıyor.

## [1.1.1] - 2026-12-20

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
