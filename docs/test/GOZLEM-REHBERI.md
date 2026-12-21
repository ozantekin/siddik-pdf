# Gözlem Rehberi (geliştirici için)

Sıddık abi test ederken yanında (ya da ekran paylaşımında) ne yapacağınız ve neye bakacağınız.

## Başlamadan
- Test sürümünü (üstte turuncu **TEST** yazısı) kendi bilgisayarında kurmasına yardım edin; sonrasında karışmayın.
- Gerçek PDF'lerinden **birkaç tane** seçmesini isteyin (fatura, form, sözleşme…). Bunları **göndermeyin ve kaydetmeyin**; biz yalnızca yapısal özellikleri not ederiz.
- Süre tutun (telefondan). Rehberdeki görevler 15–20 dakikalıktır.

## Sırasında
1. **Müdahale etmeyin, sadece izleyin.** Takıldığında hemen yardım etmeyin; en az 20–30 saniye bekleyin.
2. "Şimdi ne yapmayı düşünüyorsunuz?" diye **sesli düşünmesini** isteyin.
3. Soru sorarsa cevap vermek yerine "Sizce nereye basardınız?" diye sorun.

## Not alınacaklar (her görev için)
| Not | Neden |
|---|---|
| Takıldığı yer | Arayüz anlaşılmıyor demek |
| Aradığı ama bulamadığı düğme | İsimlendirme/yer sorunu |
| Acrobat'taki adıyla aradığı özellikler | Eksik özellik veya yanlış etiket |
| Yüz ifadesi, iç çekme, "hmm" | Memnuniyetsizlik işareti |
| Görev süresi (yaklaşık) | Zor görev tespiti |
| Yazı/rakam yanlış göründüğü yer | **Yüksek** önemli bulgu adayı |
| Dosyanın başka programda farklı göründüğü yer | **Yüksek** önemli bulgu adayı |

## Bitince sorulacak 3 soru
1. Bugün yaptığınız işlerden hangisi sizi en çok yordu ya da sinirlendirdi?
2. Acrobat'a dönmenize neden olacak en önemli eksik ne?
3. Bu programı yarın kendi işlerinizde kullanır mıydınız? Kullanmazsanız neden?

## Notları nasıl kayda dökeceksiniz
Her sorun için **ayrı kayıt**, `docs/test/BULGULAR.md` içine, şablonla (kişisel veri yok):

```
### B-001 — Kısa başlık
- Tür: Hata | Görünüm | Eksik özellik | Kullanılabilirlik | Performans
- Önem: Engelleyici | Yüksek | Orta | Düşük
- Platform/Sürüm: Windows 11 / v1.2.0-beta.1
- Ne yapıyordu: ...
- Beklenen: ...
- Olan: ...
- Tekrar üretilebilir mi: Evet / Hayır / Bilinmiyor
- Kanıt: sorun paketi adı, ekran görüntüsü (yerelde, tests/private-fixtures/B-001/)
- Durum: Yeni → İnceleniyor → Düzeltildi (vX.Y.Z) → Kullanıcı Onayladı
```

Önem tanımları: **Engelleyici** (veri kaybı, bozulma, çökme, temel görev yapılamıyor) · **Yüksek** (görev yapılıyor ama sonuç yanlış: yanlış yazı tipi, kayma, eksik harf) · **Orta** (rahatsız edici, dolaşılabilir) · **Düşük** (kozmetik).

Kurallar:
- Belge içeriğinden **alıntı yapmayın**; yalnızca yapıdan söz edin ("tablo hücresinde sayı", "gömülü alt küme yazı tipi", "taranmış sayfa").
- Sorun paketini ve ekran görüntülerini yalnızca `tests/private-fixtures/B-xxx/` içinde tutun (git'e girmez, koruma var).
- "Eksik özellik" kayıtlarını ayrı listeleyin; bunlar düzeltme sayılmaz, kapsam kararı sizdedir.
