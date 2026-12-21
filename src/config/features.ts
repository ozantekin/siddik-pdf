/**
 * Özellik bayrakları. Tamamlanmamış bir modül `false` kalır ve kararlı sürümde görünmez.
 * Her modül bitince (testler yeşil) ilgili bayrak `true` yapılır.
 */
export const FEATURES = {
  /** Modül 2: şekiller, metin kutusu yorumu, yorumlar paneli, seçme/taşıma/renk, kalıcı hale getirme. */
  annotationsV2: true,
  /** Modül 1: yazı tipiyle imza, paraf, eşik kaydırıcısı. (Henüz yapılmadı.) */
  signatureV2: false,
  /** Modül 3: formu temizle/düzleştir, ✓/✗ damgaları. (Henüz yapılmadı.) */
  formsV2: false,
  /** Modül 4: görsel filigran, üst/alt bilgi, kaldırma. (Henüz yapılmadı.) */
  headerFooterV2: false,
  /** Modül 5: izinler, sahip parolası. (Henüz yapılmadı.) */
  passwordV2: false,
  /** Modül 6: yeni seviye adları, yinelenenleri birleştirme. (Henüz yapılmadı.) */
  compressV2: false,
  /** Modül 7b: taranmış metni düzenleme (deneysel). */
  ocrEdit: false,
} as const;
