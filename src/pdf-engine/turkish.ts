/** Türkçe duyarlı küçük harfe çevirme: I→ı, İ→i (1 karakter → 1 karakter). */
export function trLower(s: string): string {
  let out = "";
  for (const ch of s) out += ch.toLocaleLowerCase("tr");
  return out;
}
export function trUpper(s: string): string {
  let out = "";
  for (const ch of s) out += ch.toLocaleUpperCase("tr");
  return out;
}
