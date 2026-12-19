# Kararlar

- Repo public + AGPL-3.0 (MuPDF AGPL; kurulum dosyası dağıtımı kaynak sunmayı gerektirir). Onaylandı.
- Redaction `Redact` annotation'ı stext ile aynı koordinat uzayında (y aşağı); PDF user-space'e çevirmeyin. Yazarken `pageH - y` gerekir (rotasyon 0 varsayımı, Faz 1'de `getTransform()` ile genelleştirilecek).
- Yeni metin `doc.addFont()` (Identity-H, subset) ile yazılır; metin glif kimliklerine `font.encodeCharacter` ile çevrilir.
- NSIS kurulum: `currentUser` modu (yönetici izni gerekmez), WebView2 `downloadBootstrapper`.
