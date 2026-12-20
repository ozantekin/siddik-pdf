/**
 * Günlüğe yazılacak her şey buradan geçer. Kural: belge içeriği, kullanıcının yazdığı metin,
 * tam dosya yolu ve kullanıcı adı günlüğe ASLA girmez.
 */

// Windows (C:\a\b, \\sunucu\paylaşım) ve Unix (/Users/x/y) yolları, en az iki bölümlü.
const PATH_RE = /(?:[A-Za-z]:[\\/]|\\\\|\/)(?:[^\s\\/:*?"<>|'`]+[\\/])+[^\s\\/:*?"<>|'`]*/g;
const URL_RE = /\b(?:https?|tauri|asset|ipc|blob):\/\/[^\s"')]+/g;

/** Kısa, geri döndürülemez parmak izi (4 onaltılık hane). Aynı ad hep aynı değeri verir; adı ele vermez. */
export function shortHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 4);
}

/** Serbest metinden yol ve adresleri temizler, uzunluğu kısıtlar. */
export function scrub(text: string, max = 300): string {
  const urls: string[] = [];
  const keepUrls = text.replace(URL_RE, (u) => {
    urls.push(u.replace(/^(\w+:\/\/[^/]*).*/, "$1/…"));
    return `\u0000${urls.length - 1}\u0000`;
  });
  const noPaths = keepUrls.replace(PATH_RE, "<yol>");
  const out = noPaths.replace(/\u0000(\d+)\u0000/g, (_m, i) => urls[+i]);
  return out.length > max ? out.slice(0, max) + "…" : out;
}

/** Belge için yalnızca kısa özet: ad yerine parmak izi, sayfa sayısı, boyut. Örn. "belge_3f2a.pdf, 12 sayfa, 2,4 MB". */
export function docSummary(name: string, pages: number, bytes: number): string {
  const size = bytes >= 1048576 ? `${(bytes / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `belge_${shortHash(name)}.pdf, ${pages} sayfa, ${size}`;
}

/** Hata → günlüğe uygun kısa metin (ad + temizlenmiş ileti + temizlenmiş yığın ilk satırları). */
export function describeError(e: unknown): string {
  if (e instanceof Error) {
    const stack = (e.stack ?? "").split("\n").slice(1, 4).map((l) => scrub(l.trim(), 140)).join(" | ");
    return scrub(`${e.name}: ${e.message}`) + (stack ? ` @ ${stack}` : "");
  }
  return scrub(String(e));
}

/** Günlük satırı: ISO zaman + düzey + olay + yalnızca temizlenmiş alanlar. */
export function formatLine(level: "bilgi" | "uyarı" | "hata", event: string, fields: Record<string, string | number | boolean> = {}, now = new Date()): string {
  const f = Object.entries(fields).map(([k, v]) => `${k}=${typeof v === "string" ? JSON.stringify(scrub(v)) : v}`).join(" ");
  return `${now.toISOString()} ${level} ${scrub(event, 60)}${f ? " " + f : ""}`;
}
