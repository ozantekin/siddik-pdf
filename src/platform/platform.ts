/** Platform tespiti ve platforma bağlı küçük yardımcılar. Bileşenlerde `if (isMac)` yerine bunlar kullanılır. */

function detectMac(): boolean {
  if (typeof navigator === "undefined") return false;
  const n = navigator as Navigator & { userAgentData?: { platform?: string } };
  return /mac/i.test(n.userAgentData?.platform ?? n.platform ?? "");
}
export const isMac: boolean = detectMac();
export const isTauri = (): boolean => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
/** macOS'ta menü çubuğu işletim sistemine ait; uygulama içi HTML menü gizlenir. */
export const hasNativeMenu = (): boolean => isMac && isTauri();

/** Dosya yolu karşılaştırma/saklama için tek biçim: Unicode NFC. APFS Türkçe karakterli adları NFD döndürebilir. */
export const normalizePath = (p: string): string => p.normalize("NFC");

/** İki yol aynı dosyayı gösteriyor mu? macOS dosya sistemi büyük/küçük harfe duyarsızdır. */
export function samePath(a: string, b: string, caseInsensitive = isMac): boolean {
  const x = normalizePath(a), y = normalizePath(b);
  return caseInsensitive ? x.toLowerCase() === y.toLowerCase() : x === y;
}

/** Listeyi NFC'ye çevirip tekilleştirir (ilk görülen kalır). */
export function uniquePaths(paths: string[], caseInsensitive = isMac): string[] {
  const out: string[] = [];
  for (const p of paths) {
    const n = normalizePath(p);
    if (!out.some((q) => samePath(q, n, caseInsensitive))) out.push(n);
  }
  return out;
}

/** Açılacak dosya listesinden PDF'leri seçer (NFC, tekil). */
export function pickPdfs(paths: string[], caseInsensitive = isMac): string[] {
  return uniquePaths(paths.filter((p) => /\.pdf$/i.test(p)), caseInsensitive);
}

export const baseName = (p: string): string => p.split(/[\\/]/).pop() ?? p;
