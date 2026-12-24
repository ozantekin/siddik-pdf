/** Dosya sistemlerinin ad sınırı 255 bayttır (Türkçe harfler UTF-8'de 2 bayt). Ek alan adlar için güvenli pay bırakılır. */
export const NAME_LIMIT = 250;

const bytes = (s: string) => new TextEncoder().encode(s).length;

/**
 * Adı, `reserve` baytlık ek (önek/sonek) sığacak biçimde kısaltır. Sığıyorsa aynen döner.
 * Kısaltılan adlar birbirine karışmasın diye özgün adın kısa bir özeti eklenir; uzantı korunur.
 */
export function fitName(name: string, reserve = 0): string {
  const max = NAME_LIMIT - reserve;
  if (bytes(name) <= max) return name;
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 && name.length - dot <= 8 ? name.slice(dot) : "";
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  const tag = `~${(h >>> 0).toString(36)}${ext}`;
  const chars = [...name.slice(0, name.length - ext.length)];
  let size = bytes(chars.join(""));
  while (chars.length && size + bytes(tag) > max) size -= bytes(chars.pop()!);
  return chars.join("") + tag;
}

/** Yolun son parçasına (dosya adına) `fitName` uygular ve eki ekler. */
export function siblingPath(path: string, suffix: string): string {
  const cut = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1;
  return path.slice(0, cut) + fitName(path.slice(cut), bytes(suffix)) + suffix;
}
