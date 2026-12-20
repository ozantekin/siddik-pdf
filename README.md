# Sıddık PDF

PDF dosyalarındaki yazıları Acrobat gibi düzenleyebileceğiniz, ücretsiz bir program.

[![Windows için indir](https://img.shields.io/badge/Windows_için_İndir-0078D4?style=for-the-badge&logo=windows&logoColor=white)](https://github.com/ozantekin/siddik-pdf/releases/latest/download/SiddikPDF-Windows.exe)
[![Mac için indir](https://img.shields.io/badge/Mac_için_İndir-000000?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/ozantekin/siddik-pdf/releases/latest/download/SiddikPDF-Mac.dmg)

Son sürüm: ![sürüm](https://img.shields.io/github/v/release/ozantekin/siddik-pdf?label=) · Windows 10/11 · macOS 12 ve üzeri (Apple Silicon ve Intel)

![Sıddık PDF ekran görüntüsü](docs/images/ekran.png)

## Neler yapabilir?

- PDF'teki yazıları değiştirir; Türkçe harfler (ç, ğ, ı, İ, ö, ş, ü) sorunsuz çalışır.
- Belgeye yeni yazı, resim, not, çizim, vurgulama ve imza ekler.
- Sayfaları döndürür, siler, sıralar; birden çok PDF'i birleştirir.
- Formları doldurur, sayfa numarası ve filigran ekler, dosyaya parola koyar.
- Taranmış sayfalardaki yazıyı tanır (internet gerekmez).
- Tamamen ücretsizdir ve internet olmadan çalışır. Bilgilerinizi hiçbir yere göndermez.

## Kurulum

<details>
<summary><b>Windows</b> (Windows 10 veya 11)</summary>

1. Yukarıdaki **Windows için İndir** düğmesine basın.
2. İnen dosyaya çift tıklayın.
3. Mavi bir **“Windows bilgisayarınızı korudu”** penceresi çıkarsa **Ek bilgi**'ye, sonra **Yine de çalıştır**'a basın.
4. Kurulum penceresinde **İleri** diyerek bitirin.
5. Başlat menüsünden **Siddik PDF**'i açın.

![Ek bilgi](docs/images/windows-uyari.png)
![Yine de çalıştır](docs/images/windows-yine-de-calistir.png)

</details>

<details>
<summary><b>Mac</b> (macOS 12 veya yenisi)</summary>

1. Yukarıdaki **Mac için İndir** düğmesine basın.
2. İnen `.dmg` dosyasını açın ve uygulamayı **Uygulamalar** klasörüne sürükleyin.
3. Uygulamalar'dan **Sıddık PDF**'i açın. “Açılmadı” uyarısı çıkarsa **Bitti**'ye basın (Çöp Sepeti'ne değil).
4. **Sistem Ayarları → Gizlilik ve Güvenlik**'e girin, aşağıda **Yine de Aç**'a basın.
5. Eski bir Mac'te (macOS 14 ve öncesi) bunun yerine uygulamaya sağ tıklayıp **Aç**'ı seçin.

![Uygulamalar'a sürükle](docs/images/mac-surukle.png)

Çıkan uyarı aşağıdaki gibi görünür. **Çöp Sepeti'ne Taşı**'ya basmayın; **Bitti**'ye basın.

<img src="docs/images/mac-uyari.png" width="320" alt="Mac uyarısı">

![Yine de Aç](docs/images/mac-yine-de-ac.png)

</details>

Bu uyarı, program ücretli bir sertifikayla imzalanmadığı için çıkar. Program internete bağlanmaz, bilgilerinizi hiçbir yere göndermez.
Ayrıntılı anlatım: [Windows kurulumu](KURULUM.md) · [Mac kurulumu](KURULUM-MAC.md)

## Güncelleme

Yeni sürüm için yukarıdaki düğmeden tekrar indirip kurmanız yeterli. Ayarlarınız ve dosyalarınız korunur.

## Sık sorulan sorular

**Taranmış PDF'teki yazıyı neden düzenleyemiyorum?**
Taranmış sayfa aslında bir fotoğraftır. Önce **OCR** düğmesiyle yazıyı tanıtın; sonra aranabilir hale gelir.

**Orijinal dosyam bozulur mu?**
Hayır. İlk kaydetmede özgün dosyanın yedeği otomatik alınır. Program beklenmedik kapanırsa dosyayı yeniden açtığınızda kaydedilmemiş hali önerilir.

**Hangi bilgisayarlarda çalışır?**
Windows 10 ve 11'de; Mac'te macOS 12 ve üzerinde (hem Apple Silicon hem Intel).

**İnternet gerekir mi?**
Hayır. Yalnızca indirirken gerekir.

**Bir şey çalışmıyor, ne yapmalıyım?**
Aşağıdaki "Sorun bildirme" bölümüne bakın.

## Sorun bildirme

[Buradan yeni kayıt açın](https://github.com/ozantekin/siddik-pdf/issues/new) ya da geliştiriciye doğrudan yazın. Ne yapmaya çalıştığınızı ve ekranda ne gördüğünüzü yazmanız yeterli.

---

## Geliştiriciler için

- Teknoloji: Tauri 2, React + TypeScript, MuPDF.js (WASM), tesseract.js. Kurulum ve geliştirme notları: [GELISTIRICI.md](GELISTIRICI.md). Sürüm notları: [CHANGELOG.md](CHANGELOG.md).
- Lisans: [AGPL-3.0](LICENSE). Üçüncü taraf lisanslar: [docs/LISANSLAR.md](docs/LISANSLAR.md).
- Önceki sürümler: [Releases](https://github.com/ozantekin/siddik-pdf/releases).
- İndirdiğiniz dosyayı doğrulamak için: sürümün sayfasındaki `SHA256SUMS.txt` ile karşılaştırın (`shasum -a 256 dosya` veya Windows'ta `certutil -hashfile dosya SHA256`).
