# Kararlar

- Repo public + AGPL-3.0 (MuPDF AGPL; kurulum dosyası dağıtımı kaynak sunmayı gerektirir). Onaylandı.
- Redaction `Redact` annotation'ı stext ile aynı koordinat uzayında (y aşağı); PDF user-space'e çevirmeyin. Yazarken `pageH - y` gerekir (rotasyon 0 varsayımı, Faz 1'de `getTransform()` ile genelleştirilecek).
- Yeni metin `doc.addFont()` (Identity-H, subset) ile yazılır; metin glif kimliklerine `font.encodeCharacter` ile çevrilir.
- NSIS kurulum: `currentUser` modu (yönetici izni gerekmez), WebView2 `downloadBootstrapper`.
- Faz 2: mevcut görseller içerikten düzenlenmez; redaction ile kaldırılıp aynı `fz_image` (JPEG yeniden sıkıştırılmaz) yeni ctm ile eklenir. Döndürme/yansıma ctm'de korunur.
- Metin bloğu tek tıkla seçilir, çift tıkla düzenlenir (Delete/ok tuşları seçili nesneye uygulanır).
- Sayfa işlemleri (döndür/sil/sırala/ekle/birleştir) tek bir geri al adımıdır; tüm sayfalar silinemez.
- Faz 3: vurgulama/altını çiz/üstünü çiz PDF annotation olarak saklanır (QuadPoints stext uzayında); seçilebilir metin ve arama bozulmaz. İşaretler yalnızca Vurgula modunda tıklanıp silinir.
- İmza: tarayıcı/WebView localStorage'da saydam PNG (en çok 6) olarak yerel saklanır, hiçbir yere gönderilmez. Yerleştirilen imza normal görsel nesnesidir (taşı/boyutlandır/sil). Bu bir görsel imzadır, dijital (kriptografik) imza değildir.
- Worker WASM'ı en üst düzey await ile başladığı için istemci "siddik-engine-ready" iletisini bekler (aksi halde ilk çağrılar kaybolup açılış takılabiliyordu).
- Form doldurma (AcroForm): metin, çok satırlı metin, onay kutusu, radyo, açılır liste ve liste kutusu desteklenir; düğme ve dijital imza alanları yok sayılır. Değer alandan çıkınca (metin) ya da anında (seçim) PDF'e yazılır, her değişiklik geri alınabilir. Radyo durumu grup değerinden değil kutunun /AS girdisinden okunur. Türkçe karakterler MuPDF'in alan görünümünde doğru çizilir (test var). XFA formları desteklenmez.
- Filigran ve sayfa numarası: sayfa içeriğine eklenen gerçek metin (Liberation Sans, saydamlık ExtGState ca/CA) olarak yazılır; aranabilir/seçilebilir, tek adımda geri alınır. Konum görüntü uzayında hesaplandığı için döndürülmüş sayfalarda da okunur yerde çıkar. Filigran "gizlilik" sağlamaz: metin kaldırılabilir. Kalıcı kaldırma için ayrı bir araç yok (geri al yalnızca oturum içinde).
