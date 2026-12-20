# Güncelleme testi

## Otomatik
- `src-tauri/src/update.rs` testleri: yalnızca `github.com`, `objects.githubusercontent.com`, `release-assets.githubusercontent.com` (https) izinli; yerel sunucu yalnızca debug + `SIDDIK_UPDATE_ENDPOINT`.
- `tests/updater-manifest.test.ts`: `latest.json` yapısı. `src/update-policy.test.ts`: günde bir denetim, "Sonra" = 3 gün, güncelleme sonrası bildirim.
- `npm run test:csp`: üretim derlemesi + gerçek CSP; ihlal yok, dışarıya tek istek yok.
- `release.yml`: anahtar yoksa/yer tutucuysa kırılır; `latest.json` üretilir/doğrulanır; kararlı sürümde `latest/download/latest.json` 200 + geçerli JSON; ön sürümde `latest` bağlantısı ön sürümü göstermemeli.

## Mac uçtan uca (yerel sunucu, atılacak test anahtarı)
Atılacak anahtarla 9.0.0 ve 9.0.1 debug derlenir; `latest.json` yerel sunucudan verilir; 9.0.0 `SIDDIK_UPDATE_ENDPOINT` ile açılır. Senaryolar: yeni sürüm, aynı/eski sürüm, bozuk imza, sunucu kapalı, kaydedilmemiş değişiklik.

## Windows elle kontrol listesi (yayından sonra)
- [ ] 10 sn sonra "Yeni sürüm hazır" görünür.
- [ ] Yardım → Güncellemeleri Denetle çalışır.
- [ ] Şimdi Güncelle → ilerleme → Yeniden Başlat ve Kur; yönetici izni istenmez.
- [ ] Açılınca "X sürümüne güncellendi" görünür; ayarlar/son açılanlar korunur.
- [ ] İnternet kapalıyken açılış sorunsuz.
- [ ] Kaydedilmemiş değişiklikle "Kaydet ve Güncelle" sorulur.
- [ ] Ayarlar'dan kapatılınca denetim yapılmaz.
