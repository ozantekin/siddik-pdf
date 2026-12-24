export type Rect = [number, number, number, number]; // x0,y0,x1,y1 — sayfa uzayı (y aşağı)
export type RGB = [number, number, number]; // 0..1

export interface TextLine {
  bbox: Rect;
  x: number; // taban çizgisi başlangıcı
  y: number; // taban çizgisi (y aşağı)
  text: string;
  fontName: string;
  size: number;
  color: RGB;
  bold: boolean;
  italic: boolean;
  vertical?: boolean;
  /** Döndürülmüş (90°/180°/270°) yazı */
  rotated?: boolean;
  /** Çapraz (filigran niteliğinde) yazı: düzenleme kutusu gösterilmez */
  skewed?: boolean;
}

export interface TextBlock {
  id: string;
  /** Doluysa blok güvenle düzenlenemez; değer kullanıcıya gösterilecek Türkçe nedendir. */
  locked?: string;
  bbox: Rect;
  lines: TextLine[];
}

export type Align = "left" | "center" | "right" | "justify";

export interface TextStyle {
  fontKey: FontKey;
  size: number;
  color: RGB;
  bold: boolean;
  italic: boolean;
  align: Align;
  lineHeight: number; // çarpan
  underline?: boolean;
  /** Orijinal (tam gömülü) font mümkünse kullanılır; değer: orijinal font adı. */
  originalFont?: string;
}

export type FontKey = "sans" | "serif" | "mono" | "carlito" | "caladea";

export interface PageInfo {
  width: number;
  height: number;
  hasText: boolean;
}

export interface SearchHit {
  page: number;
  rects: Rect[];
}

export type Matrix6 = [number, number, number, number, number, number];

export interface ImageObj {
  id: string; // "sayfa:sıra"
  index: number;
  bbox: Rect; // sayfa uzayı (y aşağı)
  ctm: Matrix6; // birim kareyi sayfa uzayına eşler (döndürme/yansıma dahil)
  width: number; // piksel
  height: number;
}

export type MarkupType = "Highlight" | "Underline" | "StrikeOut";

export interface MarkupObj {
  index: number; // sayfa annotation listesindeki sıra
  type: MarkupType;
  color: RGB;
  rects: Rect[]; // sayfa uzayı (y aşağı)
}

export interface FormField {
  index: number; // sayfa widget listesindeki sıra
  name: string;
  kind: "text" | "checkbox" | "radio" | "combo" | "list";
  value: string; // metin / seçili seçenek; onay kutusunda "Off" dışı = işaretli
  checked: boolean; // onay kutusu / radyo
  rect: Rect; // sayfa uzayı (y aşağı)
  options: string[];
  multiline: boolean;
  readOnly: boolean;
  maxLen: number; // 0 = sınırsız
}

export interface WatermarkOptions {
  text: string;
  size: number; // pt
  color: RGB;
  opacity: number; // 0..1
  angle: number; // derece, saat yönünün tersi
  layer?: StampLayer; // varsayılan: front
}
export type StampLayer = "front" | "back";
export interface ImageWatermarkOptions {
  scale: number; // sayfa genişliğinin oranı (0.05..1)
  opacity: number; // 0..1
  angle: number;
  layer: StampLayer;
}
export interface HeaderFooterOptions {
  header: [string, string, string]; // sol, orta, sağ
  footer: [string, string, string];
  size: number;
  color: RGB;
  start: number; // {sayfa} ilk numarası
  skipFirst: boolean;
  fileName: string; // {dosyaadı}
  date: string; // {tarih}
}
export type StampKind = "wm" | "hf";
export interface StampCounts { wm: number; hf: number } // eklenen sayfa sayısı
export type NumberPosition = "bottom-center" | "bottom-right" | "bottom-left" | "top-center" | "top-right" | "top-left";
export interface PageNumberOptions {
  format: string; // {n} sayfa no, {N} toplam
  position: NumberPosition;
  size: number;
  start: number; // ilk sayfanın numarası
  skipFirst: boolean;
  color: RGB;
}

export type CompressLevel = "light" | "balanced" | "strong";
export interface CompressResult {
  before: number; // bayt
  after: number;
  images: number; // yeniden sıkıştırılan görsel sayısı
  deduped: number; // birleştirilen kopya görsel sayısı
}

export interface NoteObj {
  index: number; // sayfa annotation listesindeki sıra
  text: string;
  color: RGB;
  rect: Rect; // simge alanı, sayfa uzayı (y aşağı)
}

export interface InkObj {
  index: number; // sayfa annotation listesindeki sıra
  color: RGB;
  width: number; // pt
  strokes: [number, number][][]; // sayfa uzayı (y aşağı)
  rect: Rect;
}

export interface OcrWord {
  text: string;
  bbox: Rect; // sayfa uzayı (pt, y aşağı)
}
export interface OcrPage {
  page: number;
  words: OcrWord[];
}

export type ShapeKind = "Square" | "Circle" | "Line" | "Arrow";

/** Yorumlar panelindeki bir işaretleme (herhangi bir programdan gelenler dahil). */
export interface CommentObj {
  page: number;
  index: number; // sayfa annotation listesindeki sıra
  type: string; // Highlight, Underline, StrikeOut, Text, FreeText, Ink, Square, Circle, Line
  author: string;
  date: string; // ISO ("" olabilir)
  contents: string;
  rect: Rect; // sayfa uzayı (y aşağı)
  color: RGB;
  fill: RGB | null;
  movable: boolean;
}

export interface FormInfo {
  fields: number; // doldurulabilir alan sayısı (imza/düğme hariç)
  signatures: number; // yalnızca görüntülenebilen imza alanları
  xfa: boolean; // XFA tabanlı form: desteklenmez, salt okunur
}

/** PDF izinleri (sahip parolası olmadan geçerli olanlar). */
export interface PermSet {
  print: boolean;
  copy: boolean;
  edit: boolean;
  annotate: boolean;
  fillForms: boolean;
}
export const ALL_PERMS: PermSet = { print: true, copy: true, edit: true, annotate: true, fillForms: true };
export interface ProtectionInfo {
  protected: boolean;
  hasUserPassword: boolean; // açmak için parola gerekiyor mu
  perms: PermSet;
  restricted: boolean; // en az bir izin kapalı
  canChange: boolean; // koruma değiştirilebilir/kaldırılabilir mi (sahip parolasıyla açıldı veya kısıtsız)
}
export interface ProtectionRequest {
  userPassword: string; // "" = açmak için parola istenmez (yalnızca izinler)
  ownerPassword: string; // izinleri değiştirmek için; kısıtlama varsa zorunlu
  perms: PermSet;
}

export interface OcrPrepOptions {
  deskew: boolean;
  clean: boolean; // arka plan/gölge temizliği (yerel ikilileştirme)
}
export interface OcrPrepResult {
  png: Uint8Array;
  width: number;
  height: number;
  deskewDeg: number; // uygulanan döndürme (saat yönü +); 0 = uygulanmadı
}
