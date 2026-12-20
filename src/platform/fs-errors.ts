/** Dosya sistemi hatalarını (Tauri/tarayıcı) kullanıcıya anlaşılır Türkçe iletiye çevirir. Tanınmazsa null. */
export function classifyFsError(e: unknown): string | null {
  const m = (e instanceof Error ? e.message : String(e)).toLowerCase();
  const has = (...k: string[]) => k.some((x) => m.includes(x));
  if (has("os error 32", "os error 33", "being used by another process", "sharing violation", "ebusy", "resource busy", "text file busy"))
    return "Dosya başka bir programda açık. Kapatıp tekrar deneyin veya Farklı Kaydet'i kullanın. Değişiklikleriniz kaybolmadı.";
  if (has("os error 28", "os error 112", "no space left", "not enough space", "disk full", "enospc", "quota"))
    return "Diskte yeterli yer yok. Özgün dosyanız bozulmadı; yer açın veya başka bir konuma Farklı Kaydet'i kullanın.";
  if (has("os error 206", "filename or extension is too long", "name too long", "enametoolong"))
    return "Dosya yolu çok uzun. Dosyayı daha kısa bir klasör yoluna kaydetmek için Farklı Kaydet'i kullanın.";
  if (has("os error 30", "read-only file system", "erofs", "os error 19", "write protected"))
    return "Bu konuma kaydedilemiyor (salt okunur). Farklı Kaydet ile başka bir konum seçin.";
  if (has("os error 13", "os error 5)", "permission denied", "access is denied", "eacces", "eperm", "operation not permitted", "forbidden path"))
    return "Bu konuma kaydetme izniniz yok. Farklı Kaydet ile başka bir konum seçin.";
  if (has("os error 2)", "os error 3)", "os error 21", "os error 1167", "os error 53", "os error 67", "no such file", "cannot find the", "device is not ready", "network path", "network name", "enoent", "enodev", "i/o error", "input/output error"))
    return "Dosyaya ulaşılamıyor (sürücü veya ağ bağlantısı çıkarılmış olabilir). Değişiklikleriniz bellekte duruyor; Farklı Kaydet ile başka bir yere kaydedin.";
  return null;
}
