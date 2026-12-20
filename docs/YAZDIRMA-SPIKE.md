# Yazdırma — ön araştırma (spike) raporu

Durum: **uygulandı (onay: kullanıcı "Yazdırmaya geç" dedi).** Aşağıdaki yöntem birebir uygulandı: Dosya → Yazdır… / Ctrl-⌘+P, aralık seçimi, kâğıda sığdır/gerçek boyut, 300 DPI PNG, sayfa başına piksel sınırı 40 MP, yazdırmayı yasaklayan belgede kapalı. **Gerçek Mac/Windows yazıcı penceresi henüz elle denenmedi**; Chromium'un yazdırma çıktısı (PDF) ile düzen doğrulandı (otomatik test). Kaynak kod incelemesi yapıldı; gerçek cihazda deneme yapılmadı (disk dolu olduğu için Rust derlemesi yapılamadı, aşağıda belirtildi).

## Bulgular (Tauri 2.13.1 / wry 0.58.2 kaynak kodundan)
- **macOS:** `Webview::print()` var; WKWebView'in yerel yazdırma penceresini açar (`printOperationWithPrintInfo`). Mac'in standart "PDF olarak kaydet" menüsü de gelir.
- **Windows:** wry, `window.print()` çağırır → WebView2'nin yazdırma penceresi (yazıcı seçimi, kopya sayısı, sayfa aralığı, çift taraflı).
- Yani **ek bağımlılık, ek yazılım, internet gerekmez.** Aynı yöntem iki sistemde de çalışır.

## Önerilen yöntem
1. Ctrl/⌘+P veya Dosya → Yazdır. Önce küçük bir pencere: **Sayfa aralığı** (tümü / geçerli / "1-3,5"), **Ölçek** (sığdır / gerçek boyut).
2. Seçilen sayfalar **300 DPI** (sayfa × 300/72) bir gizli, yalnızca yazdırmada görünen alana çizilir (`@media print`, her sayfa `page-break-after`, `@page` boyutu ilk sayfadan).
3. Windows'ta `window.print()`, macOS'ta Rust komutu `print_webview` çağrılır.
4. Bittikten sonra gizli alan temizlenir (bellek geri verilir).
5. **İzin denetimi:** belge sahibi yazdırmayı yasaklamışsa (`canPrint=false`, motor bunu zaten okuyor) menü pasif olur ve nedeni yazılır. Yasağı aşan hiçbir özellik eklenmez.

## Riskler ve çözümleri
| Risk | Çözüm |
|---|---|
| 300 DPI A4 ≈ 8,7 milyon piksel; 100 sayfa aynı anda bellekte çok büyük | Sayfalar PNG yerine **JPEG (kalite 0,92)** olarak çizilir, 20'şer sayfalık dilimler halinde hazırlanır; 150+ sayfada kullanıcıya "bu biraz sürebilir" ilerleme çubuğu gösterilir. Yine de çok büyükse (≈200+ sayfa) yazıcı sürücüsüne vektör gönderen alternatife bakılır (aşağıda). |
| Metin yazıcıda bulanık olabilir (raster) | 300 DPI düz metinde gözle ayırt edilmez; lazer yazıcılarda kabul edilebilir. İsterseniz 600 DPI seçeneği eklenir (bellek 4 kat). |
| Windows'ta WebView2 yazdırma penceresinin davranışı sürüme göre değişebilir | Gerçek Windows 10 ve 11'de denenmeden "çalışıyor" denmez; sizin yardımınızla `docs/test/` görevi yazılır. |
| WKWebView'de kenar boşlukları | `print_with_options` ile sıfır kenar boşluğu verilir; denenecek. |

## Alternatifler (**izniniz olmadan uygulanmaz**)
- Vektör kalitesinde yazdırma için sistem PDF görüntüleyicisine devretmek (geçici dosyayı varsayılan programla açıp oradan yazdırmak): kalite en iyi, ama iki ayrı uygulama gerekir ve Sıddık abi için karmaşık.
- Windows için ek bir yazdırma kütüphanesi (ör. SumatraPDF içine gömmek; GPL-3 uyumlu mu ayrıca incelenmeli). **Önermiyorum.**

## Onay istediğim karar
Önerilen yöntem (WebView yazdırma, 300 DPI, JPEG dilimli) ile ilerleyeyim mi? Onaylarsanız: önce Mac'te gerçek denemeyi yapıp raporlarım, Windows için size kısa bir test görevi veririm.
