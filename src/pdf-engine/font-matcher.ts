import type { FontKey } from "./text-model";

export interface FontMatch {
  key: FontKey;
  bold: boolean;
  italic: boolean;
  /** Orijinal ada göre yedek font kullanıldı mı (kullanıcıya bildirilir). */
  substituted: boolean;
}

const SERIF = /times|serif|georgia|cambria|caladea|garamond|minion|palatino|book|roman/i;
const MONO = /courier|mono|consolas|typewriter/i;

/** PDF font adından (ör. "ABCDEF+Arial-BoldMT") metrik uyumlu yedek fontu seçer. */
export function matchFont(pdfFontName: string, isBold = false, isItalic = false): FontMatch {
  const name = pdfFontName.replace(/^[A-Z]{6}\+/, "");
  const bold = isBold || /bold|black|heavy|semibold|demi/i.test(name);
  const italic = isItalic || /italic|oblique/i.test(name);
  const key: FontKey = MONO.test(name) ? "mono" : /sans/i.test(name) ? "sans" : SERIF.test(name) ? "serif" : "sans";
  return { key, bold, italic, substituted: true };
}

export function fontFileName(key: FontKey, bold: boolean, italic: boolean): string {
  const fam = { sans: "LiberationSans", serif: "LiberationSerif", mono: "LiberationMono" }[key];
  const style = bold && italic ? "BoldItalic" : bold ? "Bold" : italic ? "Italic" : "Regular";
  return `${fam}-${style}.ttf`;
}

export function fontLabel(key: FontKey): string {
  return { sans: "Liberation Sans", serif: "Liberation Serif", mono: "Liberation Mono" }[key];
}
