# Test Planı — kullanıcı belgeleriyle uçtan uca

Gerçek belgeler kişisel veri içerdiği için depoya **girmez**. Kopyaları `tests/private/uat/` altında (git dışı) P1–P7 adıyla durur; burada içerik yazılmaz.

| Belge | Yapısı |
|---|---|
| P1 | 1 sayfa dikey form; çok uzun dosya adı (parantez, boşluk, tarih); 2 görsel; gömülü Arial/Tahoma/Calibri + gömülü olmayan Helvetica; sıkışık tablo başlıkları |
| P2 | 1 sayfa yatay rapor; form XObject; 3 görsel (logo, kaşe); alt küme Calibri/Cambria/Times |
| P3 | 3 sayfa yatay; çapraz filigran; kapatılmamış koordinat dönüşümü |
| P4 | 4 sayfa; P3 ile aynı şablon |
| P5 | 17 sayfa; aynı şablon (büyük belge) |
| P6 | 3 sayfa; aynı şablon |
| P7 | 6 sayfa; aynı şablon |

Hiçbirinde form alanı, parola ya da döndürülmüş sayfa yok. Şifreleme/form/döndürme testleri sentetik dosyalarla (mevcut otomatik testler) kapsanır.

Durum: Geçti / Uygulanamaz / Yapılmadı.
Kanıt: `U` = gerçek tarayıcıda tıklama ve yazma (`tests/e2e/uat.spec.ts`, Chromium + WebKit, görüntüler `tests/private/uat/evidence/`), `T` = otomatik motor testi, `S` = her metin kutusunu tek tek yeniden yazıp piksel karşılaştıran tarama.

Koşum sırası notu: bu plan, filigran hatasının incelemesi başladıktan sonra yazıldı (istenen "koddan önce" sırasına uyulmadı). Son tur planın tamamı için baştan koşuldu.

Özet: 34 test — 31 geçti, 2 uygulanamaz, 1 yapılmadı. Birim: 235 geçti, 1 atlandı. CSP testi ve derleme temiz.

## Testler

| ID | Özellik | Belge | Adımlar | Beklenen | Gerçekleşen | Durum | Kanıt | Düzeltme |
|---|---|---|---|---|---|---|---|---|
| D1 | Açma | P1–P7 | Dosyayı aç | Tüm sayfalar ve küçük resimler, konsol hatasız | Beklendiği gibi | Geçti | U |  |
| D2 | Düzenle → kaydet → yeniden aç | P1–P7 | Yazıyı değiştir, indir, indirileni aç | Değişiklik var, kalan aynı | Kutu dışında piksel farkı ≤4, kayıp satır yok | Geçti | U | H2, H6 |
| D3 | İndirilen dosyanın adı | P1–P7 | Çok uzun Türkçe adla kaydet | Ad aynen korunur | Aynı (WebKit adı ayrışık Unicode verir, harfler aynı) | Geçti | U |  |
| U1 | Uzun ad: başlık | P1–P7 | Aç | Taşmaz, tam ad ipucunda | Kısaltılıyor, ipucu tam | Geçti | U | H5 |
| U2 | Uzun ad: geçici/yedek/kurtarma | sentetik 254 bayt | Ekli adları üret, diske yaz | 255 baytı aşmaz | Gerçek diskte yazıldı | Geçti | T | H4 |
| U3 | Uzun yol: Son açılanlar | sentetik | 800×600 karşılama ekranı | Taşmaz, tam yol ipucunda | Beklendiği gibi | Geçti | U | H5 |
| M1 | Doğru metni seçme | P1–P7 | Yazıya tıkla | O yazı açılır | Kutudaki metin tıklananla aynı | Geçti | U | H1 |
| M2 | Filigran açılmaz | P1–P7 | Filigranın geçtiği boş yere tıkla | Hiçbir şey açılmaz | Açılmadı | Geçti | U,T | H1 |
| M3 | Düzenleme filigranı bozmaz | P3–P7 | Filigranın altındaki yazıyı değiştir | Filigran aynen durur | Piksel farkı yalnızca kutuda | Geçti | U,T | H2 |
| M4 | Komşu satırlar bozulmaz | P1–P7 | Her kutuyu tek tek yeniden yaz (1354 kutu) | Kutu dışında fark ve kayıp yok | 0 ağır hata (yalnızca kutu içinde küçük harf aralığı farkı) | Geçti | S,T | H6, H7 |
| M5 | Yazı tipi/boyut/renk/hiza | P1–P7 | Aynı metni yeniden yaz | Görünüm korunur | Uygun; gömülü olmayan/eksik harfli yazı tipinde benzeriyle yazılır ve bildirilir | Geçti | S,U | H7 |
| M6 | Türkçe harf, uzun metin, silme | P1–P7, P3 | İĞÜŞÖÇ, çok uzun metin, tümünü sil, geri al | Harfler tam, uyarı, geri alınır | Beklendiği gibi | Geçti | U |  |
| M7 | Tek/çift tık, klavye | P1–P7 | Görüntülemede çift tık; Ctrl+Enter; Esc; boş yere tık | Açar / uygular / vazgeçer | Beklendiği gibi | Geçti | U | K1, K2 |
| M8 | Kaydedip yeniden düzenleme | P1–P7 | Kaydet, yeniden aç, başka yazıyı değiştir | Önceki yazılar bozulmaz | Beklendiği gibi | Geçti | U,T | H8 |
| A1 | Metin ekle doğru yere | P1–P7 | Boş noktaya yazı ekle | Tıklanan yerde, düz | ≤4 pt sapma | Geçti | U,T | H3 |
| A2 | Görsel, filigran, sayfa no | P3 | Ekle | Sayfada ve düz | Beklendiği gibi. İmza bu belgelerde ayrıca denenmedi (aynı yerleştirme yolu; sentetik testlerde geçiyor) | Geçti | U | H3 |
| A3 | Görsel seç/taşı/sil | P2 | Logoyu taşı, geri al, sil | Yalnızca o görsel etkilenir | Beklendiği gibi | Geçti | U |  |
| A4 | Vurgulama | P3 | Filigran altındaki satırı vurgula | Yalnızca o satır | Tek alan, satırın içinde | Geçti | U,T | H9 |
| G1 | Gezinme | P1–P7 | Sayfa numarası, küçük resim | Doğru sayfa | Beklendiği gibi | Geçti | U |  |
| G2 | Yakınlaştırmada tıklama | P1–P7 | Uzaklaştır/yakınlaştır, aynı kutuya tıkla | Aynı kutu | Beklendiği gibi | Geçti | U |  |
| H1g | Geri al / yinele | P1–P7 | Düzenle, Ctrl+Z, Ctrl+Shift+Z | Geri/ileri | Beklendiği gibi | Geçti | U |  |
| H2g | Kaydedilmemiş değişiklik | P3 | Kutu açıkken başka dosya aç | Sorar, yazılan kaybolmaz | Beklendiği gibi | Geçti | U | H10 |
| H3g | Hata mesajı | bozuk dosya | PDF olmayan dosya aç | Anlaşılır Türkçe mesaj | “Bu dosya bir PDF değil.” | Geçti | U |  |
| P1a | Büyük belge | P5 (17 sayfa) | Aç, düzenle | Açma < 5 sn, işlem < 2 sn | ≈0,25 sn açma, ≈0,09 sn düzenleme (geliştirme Mac'i, tarayıcı) | Geçti | U |  |
| S1 | Küçük ekran | P1 | 1024×700 ve 800×600 | Taşma yok, düzenlenebilir | Beklendiği gibi | Geçti | U |  |
| F1 | Arama | P1–P7 | Türkçe harfli sözcük ara | Vurgular | Beklendiği gibi | Geçti | U |  |
| F2 | Sayfaları düzenle | P1–P7, P4 | Döndür; sil; geri al | Doğru | Beklendiği gibi. Sürükleyerek sıralama sentetik testlerde | Geçti | U |  |
| F3 | Sıkıştır | P2, P5 | Dengeli, uygula | Büyümez, yazılar aynı | Beklendiği gibi (P2 kazancı yalnızca %1; uyarılıyor) | Geçti | U |  |
| F4 | Parola | P1 | Koy, yeniden aç | Parola sorar ve açar | Beklendiği gibi | Geçti | U |  |
| F5 | Birleştirme | P1 + P3 | Birleştir | Sayfa sayısı toplamı | Beklendiği gibi | Geçti | U |  |
| F8 | Yazdırma penceresi | P1 + P3 | Ctrl+P | Pencere açılır | Açıldı; gerçek yazıcıya gönderilmedi | Geçti | U |  |
| F6 | Form doldurma | — | — | — | Belgelerde form alanı yok | Uygulanamaz | (sentetik testler geçiyor) |  |
| F7 | OCR | — | — | — | Belgelerin hepsinde metin katmanı var | Uygulanamaz | (sentetik testler geçiyor) |  |
| F9 | Masaüstü uygulaması (Windows/Mac): gerçek diske kayıt, yerel menü | — | — | — | Bu oturumda masaüstü uygulaması elle sürülmedi | Yapılmadı |  |  |

## Bulunan hatalar

| No | Sorun | Kök neden | Çözüm |
|---|---|---|---|
| H1 | Tıklayınca filigran açılıyor | Çapraz filigranın kutusu tüm sayfayı kaplıyor ve üstte duruyor | Çapraz yazıya kutu verilmez; küçük kutular üstte; yan/ters yazı kilitli |
| H2 | Düzenleme filigran harflerini siliyor | Silme alanına değen her harf gidiyor | Filigran geçici çıkarılıp silmeden sonra aynen geri konur |
| H3 | Eklenen yazı/görsel ters ve yanlış yerde | Belge koordinat dönüşümünü kapatmadan bırakıyor | Ekleme öncesi mevcut içerik q…Q ile yalıtılır |
| H4 | Çok uzun adda kayıt/yedek/kurtarma başarısız olabilir | Ekli adlar 255 baytı aşıyor | Ekli adlar sığacak biçimde kısaltılır |
| H5 | Uzun ad arayüzde taşıyor | Kısaltma yok | Kısaltma + tam ad ipucunda |
| H6 | Komşu satır siliniyor | Silme alanı satır kutusunun tamamıydı | Satır gövdesinden ince şerit silinir |
| H7 | Hücre yeniden yazılınca taşıyor | Aynı satırın parçaları ayrı satır sayılıyordu | Tek satır olarak ele alınır |
| H8 | Kaydedilip yeniden düzenlenen belgede başka yazılar bozuluyor | Var olan yazı tipi kaynağının adı yeniden üretiliyordu | Kullanılmayan ad seçilir |
| H9 | Tek satır vurgusu sayfanın başka yerlerini boyuyor | Seçim içerik çizim sırasını izliyordu | Seçim ekrandaki konuma göre yapılır |
| H10 | Yazı kutusu açıkken Kaydet/başka dosya aç yazılanı kaybettiriyor | Kutu uygulanmadan işlem yapılıyordu | Önce kutu uygulanır |

## Kullanım kolaylığı

| No | Sürtünme | Ekleme |
|---|---|---|
| K1 | Düzenlemek için çift tık gerekiyordu | Tek tık düzenler, boş yere tık uygular, Shift+tık taşır/siler |
| K2 | Açılan belgede yazıya tıklayınca bir şey olmuyordu | Görüntülemede çift tık doğrudan düzenlemeye götürür; panelde ipucu |
| K3 | Kaydedilmediği fark edilmiyordu | Kaydet düğmesi mavi |
| K4 | Yazarken kutu satırı bölüyordu | Kutu yazıyla genişler, imleç sonda açılır |
| K5 | Taşan yazı fark edilmiyordu | Uyarı; kutuda "Vazgeç" ve "Bu yazıyı sil" |
| K6 | Yazı tipi listede yanlış görünüyordu | "Belgenin yazı tipi" seçeneği ve anlaşılır bildirim |
