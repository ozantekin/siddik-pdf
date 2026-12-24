import * as mupdf from "mupdf";
import { fontFileName, matchFont } from "./font-matcher";
import { ALL_PERMS, type PermSet, type ProtectionInfo, type ProtectionRequest } from "./text-model";
import { IDENTITY, isSkewed, mul, scan, type Mat, type ResKind, type ScanHooks } from "./content";
import { binarizeLocal, estimateTextSkew, rotateGray, type Gray } from "./ocr-prep";
import type { OcrPrepOptions, OcrPrepResult } from "./text-model";
import type { FormInfo, ImageWatermarkOptions, HeaderFooterOptions, StampKind, StampCounts, StampLayer, CommentObj, ShapeKind, OcrPage, InkObj, NoteObj, CompressLevel, CompressResult, WatermarkOptions, PageNumberOptions, FormField, Align, ImageObj, Matrix6, MarkupObj, MarkupType, PageInfo, RGB, SearchHit, TextBlock, TextLine, TextStyle, Rect } from "./text-model";
import { trLower } from "./turkish";

export type FontLoader = (fileName: string) => Promise<Uint8Array>;

const HISTORY_LIMIT = 50;
/** Geri alma geçmişi için toplam bellek bütçesi (bayt). Aşılırsa en eski adımlar düşer; en az 1 adım her zaman tutulur. */
export const HISTORY_BUDGET = 400 * 1048576;

/** Bütçeyi aşan en eski kayıtları atar. Saf fonksiyon (test edilebilir). */
export function trimHistory(stack: { length: number }[], budget: number, limit: number): void {
  while (stack.length > limit) stack.shift();
  let total = stack.reduce((n, x) => n + x.length, 0);
  while (stack.length > 1 && total > budget) total -= stack.shift()!.length;
}

import { exifOrientation, orientationMatrix, unsupportedImageMessage } from "./image-meta";
import { EngineError } from "./errors";
import { COLUMN_GAP, detectLayout, mergeFragments, mergeParagraphs, splitCells, joinRows } from "./layout";
export { EngineError };

/** Kaynak sözlüğünde henüz kullanılmayan bir ad (`ad_0` gibi alt adlar da boş olmalı). */
function freshName(dict: mupdf.PDFObject, prefix: string, start: number): string {
  const used: string[] = [];
  dict.forEach((_v, k) => used.push(String(k)));
  let n = start;
  while (used.some((u) => u === `${prefix}${n}` || u.startsWith(`${prefix}${n}_`))) n++;
  return `${prefix}${n}`;
}

/**
 * Bir satırı silmek için satırın gövdesinden geçen ince şerit. Redaction dikdörtgene değen her harfi götürür;
 * satır kutusunun tamamı kullanılırsa sıkışık tablolarda üst/alt satırın harfleri de silinir.
 */
const eraseBand = (l: TextLine): Rect =>
  l.vertical ? l.bbox : [l.bbox[0] + 0.3, l.y - l.size * 0.35, Math.max(l.bbox[0] + 0.6, l.bbox[2] - 0.3), l.y - l.size * 0.2];

/** İçerik akışları bayt dizisidir; her bayt tek karaktere karşılık gelecek şekilde okunup yazılır. */
function latin1(b: Uint8Array): string {
  let out = "";
  for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return out;
}
function fromLatin1(s: string): Uint8Array {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 255;
  return b;
}

export interface EditResult {
  fontFallback?: boolean; // orijinal font istenmişti ama glif eksik
  overflow: boolean; // metin kutudan taştı, kutu aşağı büyüdü
  bottom: number;
}

/** Güvenle yeniden yazılamayan metin türleri: neden döndürür, düzenlenebiliyorsa undefined. */
export function lockedReason(lines: TextLine[]): string | undefined {
  if (lines.some((l) => l.rotated)) return "Döndürülmüş (yan veya ters) yazı düzenlenemez; yazı bozulmasın diye kilitli.";
  if (lines.some((l) => l.vertical)) return "Dikey yazılmış metin düzenlenemez. Belgenin geri kalanı düzenlenebilir.";
  if (lines.some((l) => /^Type3\b/.test(l.fontName))) return "Bu yazı resim gibi çizilmiş (Type3 yazı türü); düzenlenemez. Üzerine yeni metin kutusu ekleyebilirsiniz.";
  if (lines.some((l) => /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFF]/.test(l.text))) return "Sağdan sola yazılan diller (Arapça, İbranice…) henüz düzenlenemez; yazı bozulmasın diye kilitli.";
  return undefined;
}

export interface OpenInfo { pageCount: number; repaired: boolean; readOnly: boolean; canPrint: boolean }

interface MultiPart { ref: mupdf.PDFObject; bytes: 1 | 2; width: (code: number) => number }
/** Her karakterin farklı bir gömülü alt kümeden (aynı yazı tipi ailesi) alındığı durum. */
interface Multi { parts: MultiPart[]; pick: Map<string, { p: number; code: number }>; spaceW: number }
interface OrigFont { font: mupdf.Font; ref?: mupdf.PDFObject; cid?: Map<string, number>; bytes?: 1 | 2; widthOf?: (code: number) => number; multi?: Multi }

/** CIDFont /W ve /DW tablosundan "CID → genişlik (em)" fonksiyonu. */
function cidWidths(desc: mupdf.PDFObject): ((cid: number) => number) & { has: (cid: number) => boolean } {
  const dw = desc.get("DW");
  const def = (dw.isNumber() ? dw.asNumber() : 1000) / 1000;
  const table = new Map<number, number>();
  const W = desc.get("W");
  if (W && !W.isNull() && W.isArray()) {
    let i = 0;
    while (i < W.length) {
      const c = W.get(i).asNumber();
      const nx = W.get(i + 1);
      if (nx.isArray()) {
        for (let k = 0; k < nx.length; k++) table.set(c + k, nx.get(k).asNumber() / 1000);
        i += 2;
      } else {
        const c2 = nx.asNumber(), w = W.get(i + 2).asNumber() / 1000;
        for (let k = c; k <= c2 && k - c < 70000; k++) table.set(k, w);
        i += 3;
      }
    }
  }
  // /W'de ve /DW'de karşılığı olmayan CID'in genişliği belirsizdir (oluşturucu 1000 varsayar): geçersiz sayılır.
  const fn = ((cid: number) => table.get(cid) ?? def) as ((cid: number) => number) & { has: (cid: number) => boolean };
  fn.has = (cid) => table.has(cid) || dw.isNumber();
  return fn;
}

/** ToUnicode CMap'inden karakter → CID tablosu (yalnızca tek karakterlik eşleşmeler). */
export function parseToUnicode(cmap: string): Map<string, number> {
  const out = new Map<string, number>();
  const uni = (hex: string): string | null => {
    const cps: number[] = [];
    for (let i = 0; i < hex.length; i += 4) cps.push(parseInt(hex.slice(i, i + 4), 16));
    const str = String.fromCodePoint(...cps);
    return [...str].length === 1 ? str : null;
  };
  const put = (cid: number, hex: string) => {
    const u = uni(hex);
    if (u && !out.has(u)) out.set(u, cid);
  };
  for (const blk of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>/g)) put(parseInt(m[1], 16), m[2]);
  for (const blk of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const m of blk[1].matchAll(/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(\[[^\]]*\]|<[0-9a-fA-F]+>)/g)) {
      const lo = parseInt(m[1], 16), hi = parseInt(m[2], 16);
      if (m[3].startsWith("[")) {
        [...m[3].matchAll(/<([0-9a-fA-F]+)>/g)].forEach((x, i) => put(lo + i, x[1]));
      } else {
        const h = m[3].slice(1, -1);
        const base = parseInt(h.slice(-4), 16);
        for (let c = lo; c <= hi && c - lo < 65536; c++) put(c, h.slice(0, -4) + (base + c - lo).toString(16).padStart(4, "0"));
      }
    }
  }
  return out;
}

export class PdfEngine {
  private doc: mupdf.PDFDocument | null = null;
  private perms = { edit: true, print: true };
  private undoStack: Uint8Array[] = [];
  private redoStack: Uint8Array[] = [];
  private fontCache = new Map<string, { font: mupdf.Font; ref: mupdf.PDFObject }>();
  private fontData = new Map<string, Uint8Array>();
  private _dirty = false;
  /** Kaydederken uygulanacak parola (null = korumasız). Açılışta parolalı belge korumalı kalır. */
  private protection: { user: string; owner: string; perms: PermSet } | null = null;
  /** Sahip parolasıyla açıldı (veya izinler kısıtsız): koruma değiştirilebilir. */
  private canChangeProtection = true;

  private loadFont: FontLoader;
  constructor(loadFont: FontLoader) {
    this.loadFont = loadFont;
  }

  // ---------- belge ----------
  open(data: Uint8Array, password?: string): OpenInfo {
    // "%PDF-" imzası ilk 1 KB içinde aranır (bazı dosyaların başında çöp bayt olabilir).
    const head = new TextDecoder("latin1").decode(data.subarray(0, 1024));
    if (!head.includes("%PDF-")) throw new EngineError("NOT_PDF", "Bu dosya bir PDF değil.");
    let doc: mupdf.Document;
    try {
      doc = mupdf.Document.openDocument(data, "application/pdf");
    } catch {
      throw new EngineError("UNREADABLE", "Bu dosya açılamadı; dosya bozuk olabilir.");
    }
    if (!(doc instanceof mupdf.PDFDocument)) throw new EngineError("NOT_PDF", "Bu dosya bir PDF değil.");
    // DİKKAT: MuPDF'te doğrulamadan sonra needsPassword() çağırmak içerik çözmeyi bozuyor; yalnızca bir kez, önce çağır.
    const encrypted = doc.needsPassword();
    const auth = encrypted ? doc.authenticatePassword(password ?? "") : 0;
    if (encrypted && !auth) {
      throw new EngineError("PASSWORD", "Bu PDF parola ile korunuyor.");
    }
    const permsOf = (): PermSet => {
      // /P, sahip parolasıyla açılsa da özgün izinleri gösterir (hasPermission sahibe hep true döner)
      try {
        const p = doc.getTrailer().get("Encrypt").get("P").asNumber() | 0;
        return { print: !!(p & 4), edit: !!(p & 8), copy: !!(p & 16), annotate: !!(p & 32), fillForms: !!(p & 256) };
      } catch {
        return { ...ALL_PERMS };
      }
    };
    let pageCount: number;
    try {
      pageCount = doc.countPages();
      if (pageCount < 1) throw new Error("sayfa yok");
      doc.loadPage(0); // bozuk sayfa ağacı burada ortaya çıkar
    } catch {
      throw new EngineError("UNREADABLE", "Bu dosya açılamadı; dosya bozuk olabilir.");
    }
    // Açma parolası boş (yalnızca sahip parolalı) belgelerde needsPassword() false döner; şifrelemeyi /Encrypt'ten de anla.
    let hasEncrypt = encrypted;
    if (!hasEncrypt) {
      try { hasEncrypt = !doc.getTrailer().get("Encrypt").isNull(); } catch { /* şifresiz */ }
    }
    if (hasEncrypt) {
      const perms = permsOf();
      const owner = (auth & 4) !== 0;
      // Sahip parolası bilinmiyorsa kısıtlamalar korunsun diye rastgele bir sahip parolası atanır (kaydedilen kopyada izinler değişmez).
      this.protection = { user: password ?? "", owner: owner ? (password ?? "") : PdfEngine.randomPassword(), perms };
      this.canChangeProtection = owner || Object.values(perms).every(Boolean);
    } else {
      this.protection = null;
      this.canChangeProtection = true;
    }
    this.doc = doc;
    this.undoStack = [];
    this.redoStack = [];
    this.fontCache.clear();
    this._dirty = false;
    this.perms = { edit: doc.hasPermission("edit"), print: doc.hasPermission("print") };
    return { pageCount, repaired: doc.wasRepaired(), readOnly: !this.perms.edit, canPrint: this.perms.print };
  }

  private d(): mupdf.PDFDocument {
    if (!this.doc) throw new EngineError("NO_DOC", "Açık bir belge yok.");
    return this.doc;
  }
  /** Sayfayı yükleyip yapılandırılmış metni verir; iş bitince WASM nesnelerini hemen serbest bırakır. */
  private withText<T>(i: number, flags: string, fn: (st: mupdf.StructuredText) => T): T {
    const pg = this.page(i);
    const st = pg.toStructuredText(flags);
    try {
      return fn(st);
    } finally {
      try {
        st.destroy();
        (pg as unknown as { destroy?: () => void }).destroy?.();
      } catch {
        /* zaten serbest */
      }
    }
  }

  private page(i: number): mupdf.PDFPage {
    return this.d().loadPage(i);
  }

  pageCount(): number {
    return this.d().countPages();
  }
  isDirty(): boolean {
    return this._dirty;
  }
  markDirty(): void {
    this._dirty = true;
  }
  markSaved(): void {
    this._dirty = false;
  }

  pageInfo(i: number): PageInfo {
    const p = this.page(i);
    const [x0, y0, x1, y1] = p.getBounds();
    return { width: x1 - x0, height: y1 - y0, hasText: this.collectLines(i).length > 0 };
  }

  allPageSizes(): { width: number; height: number }[] {
    const n = this.pageCount();
    const out: { width: number; height: number }[] = [];
    for (let i = 0; i < n; i++) {
      const [x0, y0, x1, y1] = this.page(i).getBounds();
      out.push({ width: x1 - x0, height: y1 - y0 });
    }
    return out;
  }

  renderPage(i: number, scale: number): Uint8Array {
    const pg = this.page(i);
    const pix = pg.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
    try {
      return pix.asPNG().slice();
    } finally {
      // WASM belleği GC'yi beklemeden serbest bırakılır (Worker'da bellek baskısı GC'yi tetiklemez).
      pix.destroy();
      (pg as unknown as { destroy?: () => void }).destroy?.();
    }
  }

  /**
   * Çıktıyı üretir. `garbage` seçeneği belgeyi yerinde yeniden numaralar ve kullanılmayan nesneleri atar;
   * canlı belgeyi bozmamak için bir kopya üzerinde çalışılır (silinen görsel/metin nesneleri dosyada kalmaz).
   */
  save(): Uint8Array {
    const copy = mupdf.Document.openDocument(this.snapshot(), "application/pdf") as mupdf.PDFDocument;
    return PdfEngine.serialize(copy, this.protection);
  }

  isProtected(): boolean {
    return this.protection !== null;
  }

  private static randomPassword(): string {
    const a = new Uint8Array(24);
    crypto.getRandomValues(a);
    return [...a].map((b) => "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 57]).join("");
  }

  getProtection(): ProtectionInfo {
    const p = this.protection;
    const perms = p?.perms ?? { ...ALL_PERMS };
    return { protected: !!p, hasUserPassword: !!p && p.user !== "", perms, restricted: !Object.values(perms).every(Boolean), canChange: this.canChangeProtection };
  }

  /**
   * Kaydederken uygulanacak korumayı ayarlar; null korumayı kaldırır. Geri al listesine girmez.
   * İzin kısıtlı bir belgenin kısıtları, sahip parolası olmadan değiştirilemez/kaldırılamaz (izinler aşılmaz).
   */
  setProtection(req: ProtectionRequest | null): void {
    this.d();
    if (!this.canChangeProtection) throw new EngineError("READONLY", "Bu belgenin izinleri sahip parolası olmadan değiştirilemez. Dosyayı sahip parolasıyla açın.");
    if (req) {
      const bad = (s: string) => /[,=]/.test(s);
      if (bad(req.userPassword) || bad(req.ownerPassword)) throw new EngineError("INVALID", "Parola virgül (,) ve eşittir (=) içeremez.");
      const restricted = !Object.values(req.perms).every(Boolean);
      if (!req.userPassword && !restricted) throw new EngineError("INVALID", "Açma parolası veya en az bir izin kısıtı gerekir.");
      if (restricted && !req.ownerPassword) throw new EngineError("INVALID", "İzinleri kısıtlamak için sahip parolası gerekir.");
      this.protection = { user: req.userPassword, owner: req.ownerPassword || req.userPassword, perms: { ...req.perms } };
      this.canChangeProtection = true;
    } else this.protection = null;
    this._dirty = true;
  }

  /** Eski arayüz: tek parola (açma + sahip), kısıtsız. */
  setPassword(pw: string | null): void {
    this.setProtection(pw === null ? null : { userPassword: pw, ownerPassword: pw, perms: { ...ALL_PERMS } });
  }

  // ---------- geri al / yinele ----------
  private snapshot(): Uint8Array {
    return this.d().saveToBuffer("encrypt=none").asUint8Array().slice(); // geri al kayıtları açık, parola yalnızca save()'de uygulanır
  }
  private beforeMutation(): void {
    if (!this.perms.edit) throw new EngineError("READONLY", "Bu belgenin sahibi düzenlemeye izin vermiyor.");
    this.undoStack.push(this.snapshot());
    trimHistory(this.undoStack, HISTORY_BUDGET, HISTORY_LIMIT);
    this.redoStack = [];
    this._dirty = true;
  }
  private restore(data: Uint8Array): void {
    // Eski belge WASM belleğinde kalmasın (GC'yi beklemeden serbest bırak).
    const old = this.doc;
    this.doc = mupdf.Document.openDocument(data, "application/pdf") as mupdf.PDFDocument;
    this.fontCache.clear();
    this._dirty = true;
    try {
      (old as unknown as { destroy?: () => void })?.destroy?.();
    } catch {
      /* zaten serbest */
    }
  }
  canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  canRedo(): boolean {
    return this.redoStack.length > 0;
  }
  undo(): boolean {
    const prev = this.undoStack.pop();
    if (!prev) return false;
    this.redoStack.push(this.snapshot());
    this.restore(prev);
    return true;
  }
  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.undoStack.push(this.snapshot());
    this.restore(next);
    return true;
  }

  // ---------- metin okuma ----------
  private collectLines(pageIndex: number): { block: number; line: TextLine }[] {
    return this.withText(pageIndex, "preserve-spans", (st) => this.collectLinesFrom(st));
  }

  private collectLinesFrom(st: mupdf.StructuredText): { block: number; line: TextLine }[] {
    const out: { block: number; line: TextLine }[] = [];
    let block = -1;
    interface Cur { vertical: boolean; rotated: boolean; skewed: boolean; text: string; x: number; y: number; font: mupdf.Font; size: number; color: RGB; bbox: Rect; right: number; ink: number; split: boolean; q: Rect | null }
    let cur: Cur | null = null;
    let lineBox: Rect = [0, 0, 0, 0];
    let vertical = false;
    let rotated = false;
    let skewed = false;
    let splitSeen = false;
    const toRgb = (c: number[]): RGB =>
      c.length >= 3 ? [c[0], c[1], c[2]] : c.length === 1 ? [c[0], c[0], c[0]] : [0, 0, 0];
    const flush = () => {
      if (cur && cur.text.trim()) {
        cur.text = cur.text.replace(/\s+$/, "");
        const name = cur.font.getName();
        const m = matchFont(name, cur.font.isBold(), cur.font.isItalic());
        out.push({
          block,
          line: {
            // Satır ortadan bölündüyse (tablo hücreleri) kutu, yalnızca o parçanın harflerinden hesaplanır.
            bbox: cur.split && cur.q ? ([cur.q[0], Math.min(cur.q[1], cur.bbox[1]), cur.ink, Math.max(cur.q[3], cur.bbox[3])] as Rect) : ([cur.bbox[0], cur.bbox[1], Math.min(cur.bbox[2], cur.ink + 0.5), cur.bbox[3]] as Rect),
            x: cur.x,
            y: cur.y,
            text: cur.text,
            fontName: name,
            size: Math.round(cur.size * 100) / 100,
            color: cur.color,
            bold: m.bold,
            italic: m.italic,
            vertical: cur.vertical || undefined,
            rotated: cur.rotated || undefined,
            skewed: cur.skewed || undefined,
          },
        });
      }
      cur = null;
    };
    st.walk({
      beginTextBlock: () => {
        block++;
      },
      beginLine: (bbox, wmode, dir) => {
        lineBox = [...bbox] as Rect;
        vertical = wmode === 1;
        skewed = !vertical && !!dir && isSkewed(dir[0], dir[1]);
        rotated = !vertical && !skewed && !!dir && dir[0] < 0.99;
        cur = null;
      },
      onChar: (c, origin, font, size, quad, color) => {
        const xs = [quad[0], quad[2], quad[4], quad[6]], ys = [quad[1], quad[3], quad[5], quad[7]];
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        const blank = /\s/.test(c);
        if (blank && !cur) return; // satır başındaki boşluklar atlanır (x konumu ilk görünür harften)
        // Aynı satırda çok geniş boşluk (boşluk harfleri dahil) = ayrı sütun/hücre: ayrı satır olarak bölünür.
        if (cur && !blank && !vertical && x0 - cur.ink > Math.max(size, cur.size) * COLUMN_GAP) {
          cur.split = true; // ilk parça da kendi harf kutusunu kullanır
          flush();
          splitSeen = true;
        }
        if (!cur) {
          cur = { vertical, rotated, skewed, text: "", x: origin[0], y: origin[1], font, size, color: toRgb(color as number[]), bbox: lineBox, right: x1, ink: x1, split: splitSeen, q: null };
        }
        if (!blank) cur.ink = x1;
        cur.text += c;
        cur.right = Math.max(cur.right, x1);
        cur.q = cur.q ? ([Math.min(cur.q[0], x0), Math.min(cur.q[1], y0), Math.max(cur.q[2], x1), Math.max(cur.q[3], y1)] as Rect) : ([x0, y0, x1, y1] as Rect);
      },
      endLine: () => {
        // Bölünmüş satırın ilk parçası da kendi harf kutusunu kullanmalı.
        flush();
        splitSeen = false;
      },
    });
    return out;
  }

  getTextBlocks(pageIndex: number): TextBlock[] {
    const groups = new Map<number, TextLine[]>();
    for (const { block, line } of this.collectLines(pageIndex)) {
      if (line.skewed) continue; // çapraz filigran: tıklanamaz, sayfanın kalanını örtmesin
      if (!groups.has(block)) groups.set(block, []);
      groups.get(block)!.push(line);
    }
    const blocks = [...groups.entries()].map(([b, raw]) => {
      const lines = mergeFragments(raw);
      return {
        id: `${pageIndex}:${b}`,
        locked: lockedReason(lines),
        lines,
        bbox: [
          Math.min(...lines.map((l) => l.bbox[0])),
          Math.min(...lines.map((l) => l.bbox[1])),
          Math.max(...lines.map((l) => l.bbox[2])),
          Math.max(...lines.map((l) => l.bbox[3])),
        ] as Rect,
      };
    });
    return mergeParagraphs(blocks.flatMap(splitCells).map(joinRows)).map((b) => ({ ...b, locked: lockedReason(b.lines) }));
  }

  pageText(pageIndex: number): string {
    return this.withText(pageIndex, "", (st) => st.asText());
  }

  // ---------- arama (Türkçe duyarlı) ----------
  search(query: string): SearchHit[] {
    const q = trLower(query.trim());
    if (!q) return [];
    const hits: SearchHit[] = [];
    for (let p = 0; p < this.pageCount(); p++) {
      const rects: Rect[] = [];
      let chars: { c: string; r: Rect }[] = [];
      const flush = () => {
        const s = trLower(chars.map((x) => x.c).join(""));
        let from = 0;
        for (;;) {
          const at = s.indexOf(q, from);
          if (at < 0) break;
          const part = chars.slice(at, at + q.length).map((x) => x.r);
          rects.push([
            Math.min(...part.map((r) => r[0])),
            Math.min(...part.map((r) => r[1])),
            Math.max(...part.map((r) => r[2])),
            Math.max(...part.map((r) => r[3])),
          ]);
          from = at + q.length;
        }
        chars = [];
      };
      this.withText(p, "", (st) => st.walk({
        beginLine: () => (chars = []),
        onChar: (c, _o, _f, _s, quad) => {
          const xs = [quad[0], quad[2], quad[4], quad[6]];
          const ys = [quad[1], quad[3], quad[5], quad[7]];
          chars.push({ c, r: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
        },
        endLine: flush,
      }));
      if (rects.length) hits.push({ page: p, rects });
    }
    return hits;
  }


  // ---------- sayfa işlemleri ----------
  private afterPageOp(): { sizes: { width: number; height: number }[] } {
    this._dirty = true;
    return { sizes: this.allPageSizes() };
  }

  rotatePages(indices: number[], deg: 90 | -90 | 180): { sizes: { width: number; height: number }[] } {
    this.beforeMutation();
    for (const i of indices) {
      const po = this.page(i).getObject();
      const cur = po.get("Rotate");
      const base = cur.isNull() ? 0 : cur.asNumber();
      po.put("Rotate", this.d().newInteger((((base + deg) % 360) + 360) % 360));
    }
    return this.afterPageOp();
  }

  deletePages(indices: number[]): { sizes: { width: number; height: number }[] } {
    if (indices.length >= this.pageCount()) throw new EngineError("INVALID", "Belgedeki tüm sayfalar silinemez.");
    this.beforeMutation();
    for (const i of [...new Set(indices)].sort((a, b) => b - a)) this.d().deletePage(i);
    return this.afterPageOp();
  }

  /** Sayfaları yeni sıraya diz: order[k] = yeni k. sıradaki sayfanın eski indeksi. */
  reorderPages(order: number[]): { sizes: { width: number; height: number }[] } {
    const n = this.pageCount();
    if (order.length !== n || new Set(order).size !== n) throw new EngineError("INVALID", "Geçersiz sayfa sırası.");
    this.beforeMutation();
    // rearrangePages ek dosyaları (Names ağacı) kaybettiriyor; sayfa nesnelerini silip yeni sırayla ekleyerek aynı sonuç alınır.
    const doc = this.d();
    const refs = order.map((i) => doc.findPage(i));
    for (let i = n - 1; i >= 0; i--) doc.deletePage(i);
    refs.forEach((r, k) => doc.insertPage(k, r));
    return this.afterPageOp();
  }

  insertBlankPage(at: number, width = 595, height = 842): { sizes: { width: number; height: number }[] } {
    this.beforeMutation();
    const doc = this.d();
    const obj = doc.addPage([0, 0, width, height], 0, doc.newDictionary(), "");
    doc.insertPage(at, obj);
    return this.afterPageOp();
  }

  /** Başka bir PDF'ten (tümü veya seçilen sayfalar) `at` konumuna sayfa ekler. Birleştirme = sona ekleme. */
  insertPagesFrom(data: Uint8Array, at: number, srcPages?: number[]): { sizes: { width: number; height: number }[] } {
    let src: mupdf.PDFDocument;
    try {
      src = mupdf.Document.openDocument(data, "application/pdf") as mupdf.PDFDocument;
    } catch {
      throw new EngineError("INVALID", "Eklenecek dosya geçerli bir PDF değil.");
    }
    if (src.needsPassword()) throw new EngineError("PASSWORD", "Eklenecek PDF parola ile korunuyor.");
    const pages = srcPages ?? Array.from({ length: src.countPages() }, (_, i) => i);
    this.beforeMutation();
    const doc = this.d();
    pages.forEach((p, k) => doc.graftPage(at + k, src, p));
    return this.afterPageOp();
  }

  /** Belgeyi her `n` sayfada bir parçaya böler; her parça ayrı PDF'tir (belge değişmez). */
  splitEvery(n: number): Uint8Array[] {
    if (!Number.isInteger(n) || n < 1) throw new EngineError("INVALID", "Parça başına sayfa sayısı 1 veya daha büyük olmalı.");
    const total = this.pageCount();
    const out: Uint8Array[] = [];
    for (let a = 0; a < total; a += n) out.push(this.extractPages(Array.from({ length: Math.min(n, total - a) }, (_, k) => a + k)));
    return out;
  }

  /** Birkaç PDF'i verilen sırayla yeni tek PDF'te birleştirir (açık belgeye dokunmaz). */
  mergePdfs(files: Uint8Array[]): Uint8Array {
    if (files.length < 2) throw new EngineError("INVALID", "Birleştirmek için en az iki dosya gerekir.");
    const out = new mupdf.PDFDocument();
    for (const [i, data] of files.entries()) {
      let src: mupdf.PDFDocument;
      try {
        src = mupdf.Document.openDocument(data, "application/pdf") as mupdf.PDFDocument;
      } catch {
        throw new EngineError("INVALID", `${i + 1}. dosya geçerli bir PDF değil.`);
      }
      if (src.needsPassword()) throw new EngineError("PASSWORD", `${i + 1}. dosya parola ile korunuyor; önce parolasını kaldırın.`);
      for (let p = 0; p < src.countPages(); p++) out.graftPage(-1, src, p);
    }
    return out.saveToBuffer("garbage=2,compress").asUint8Array().slice();
  }

  /** Seçili sayfaların kopyasını, seçimin son sayfasından hemen sonra ekler. */
  duplicatePages(indices: number[]): { sizes: { width: number; height: number }[] } {
    const idx = [...new Set(indices)].sort((a, b) => a - b);
    if (!idx.length) throw new EngineError("INVALID", "Sayfa seçilmedi.");
    return this.insertPagesFrom(this.extractPages(idx), idx[idx.length - 1] + 1);
  }

  /** Seçili sayfaları yeni bir PDF olarak döndürür (belge değişmez). */
  extractPages(indices: number[]): Uint8Array {
    const out = new mupdf.PDFDocument();
    const doc = this.d();
    indices.forEach((p, k) => out.graftPage(k, doc, p));
    return out.saveToBuffer("garbage=2,compress").asUint8Array().slice();
  }

  // ---------- görseller ----------
  private walkImages(pageIndex: number): { img: mupdf.Image; bbox: Rect; ctm: Matrix6; ref?: mupdf.PDFObject }[] {
    const out: { img: mupdf.Image; bbox: Rect; ctm: Matrix6; ref?: mupdf.PDFObject }[] = [];
    this.page(pageIndex).toStructuredText("preserve-images").walk({
      onImageBlock: (bbox, transform, image) => out.push({ img: image, bbox: [...bbox] as Rect, ctm: [...transform] as Matrix6 }),
    });
    // Orijinal görsel nesnesi (yumuşak maske/JPEG verisi dahil) taşırken aynen yeniden kullanılır.
    const cands = this.imageXObjects(pageIndex);
    for (const o of out) o.ref = this.matchImageRef(cands, o.img);
    return out;
  }

  private imageXObjects(pageIndex: number): { ref: mupdf.PDFObject; w: number; h: number }[] {
    const res: { ref: mupdf.PDFObject; w: number; h: number }[] = [];
    try {
      const xo = this.page(pageIndex).getObject().get("Resources").get("XObject");
      if (!xo || xo.isNull()) return res;
      xo.forEach((v: mupdf.PDFObject) => {
        const o = v.resolve();
        if (o.get("Subtype").isName() && o.get("Subtype").asName() === "Image") res.push({ ref: v, w: o.get("Width").asNumber(), h: o.get("Height").asNumber() });
      });
    } catch {
      /* kaynak yok */
    }
    return res;
  }

  /** Aynı boyutlu adaylar arasından, çözülmüş pikselleri örtüşen nesneyi bulur. */
  private matchImageRef(cands: { ref: mupdf.PDFObject; w: number; h: number }[], img: mupdf.Image): mupdf.PDFObject | undefined {
    const w = img.getWidth(), h = img.getHeight();
    const same = cands.filter((c) => c.w === w && c.h === h);
    if (!same.length) return undefined;
    if (same.length === 1) return same[0].ref;
    try {
      const sample = (im: mupdf.Image) => {
        const px = im.toPixmap();
        const d = px.getPixels();
        const out: number[] = [];
        for (let i = 0; i < d.length; i += 997) out.push(d[i]);
        px.destroy();
        return out;
      };
      const a = sample(img);
      for (const c of same) {
        const b = sample(this.d().loadImage(c.ref));
        if (a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= 2)) return c.ref;
      }
    } catch {
      /* eşleşme bulunamadı */
    }
    return undefined;
  }

  getImages(pageIndex: number): ImageObj[] {
    return this.walkImages(pageIndex).map((o, index) => ({
      id: `${pageIndex}:${index}`,
      index,
      bbox: o.bbox,
      ctm: o.ctm,
      width: o.img.getWidth(),
      height: o.img.getHeight(),
    }));
  }

  /**
   * Yalnızca hedef görseli kaldırır. Kırpma (redaction) kutuyla çalıştığı için üst üste binen DİĞER görseller de
   * silinir; kaybolanlar aynı dönüşümle geri yerleştirilir (ör. arka plan görseli + logo).
   */
  private removeImageOnly(pageIndex: number, target: { bbox: Rect; ctm: Matrix6 }): void {
    const before = this.walkImages(pageIndex);
    this.removeImageRect(pageIndex, target.bbox);
    const after = this.walkImages(pageIndex);
    const same = (a: Matrix6, b: Matrix6) => a.every((v, i) => Math.abs(v - b[i]) < 0.01);
    for (const b of before) {
      if (same(b.ctm, target.ctm)) continue; // hedefin kendisi
      if (!after.some((a) => same(a.ctm, b.ctm))) this.placeImage(pageIndex, b.img, b.ctm, false, b.ref);
    }
  }

  private removeImageRect(pageIndex: number, bbox: Rect): void {
    const page = this.page(pageIndex);
    const a = page.createAnnotation("Redact");
    a.setRect(bbox);
    page.applyRedactions(false, mupdf.PDFPage.REDACT_IMAGE_REMOVE, mupdf.PDFPage.REDACT_LINE_ART_NONE, mupdf.PDFPage.REDACT_TEXT_NONE);
  }

  /**
   * Görseli yerleştirir. `ctm`, MuPDF stext'in görsel dönüşümü gibidir: görsel uzayı SOL ÜSTTEN başlar
   * (dik duran görsel = [w,0,0,+h,x,yÜst]). PDF'in alt-sol birim karesine çevrilir.
   */
  private placeImage(pageIndex: number, img: mupdf.Image, ctm: Matrix6, back = false, srcRef?: mupdf.PDFObject): void {
    const doc = this.d();
    const page = this.page(pageIndex);
    const ref = srcRef ?? doc.addImage(img);
    const m = mupdf.Matrix.concat(mupdf.Matrix.concat([1, 0, 0, -1, 0, 1], ctm), mupdf.Matrix.invert(page.getTransform()));
    const res = this.ownResources(page);
    let xo = res.get("XObject");
    if (xo.isNull()) {
      xo = doc.newDictionary();
      res.put("XObject", xo);
    }
    const name = freshName(xo, "FSi", doc.countObjects());
    xo.put(name, ref);
    const stream = doc.addStream(`q ${m.map((n) => +n.toFixed(5)).join(" ")} cm /${name} Do Q`, {});
    // Arka plana: ilk sırada çizilir, mevcut içerik üstüne biner.
    this.appendContent(page, stream, back ? "back" : "front");
  }

  /** Görseli en öne ("front") veya en arkaya ("back") alır; konum/boyut değişmez. */
  arrangeImage(pageIndex: number, index: number, where: "front" | "back"): ImageObj | null {
    const found = this.walkImages(pageIndex)[index];
    if (!found) return null;
    this.beforeMutation();
    this.removeImageOnly(pageIndex, found);
    this.placeImage(pageIndex, found.img, found.ctm, where === "back", found.ref);
    const all = this.getImages(pageIndex);
    return (where === "back" ? all[0] : all[all.length - 1]) ?? null;
  }

  /** Yeni görsel ekler (PNG/JPG). x,y: sol üst; w: genişlik (orantılı yükseklik). */
  addImage(pageIndex: number, data: Uint8Array, x: number, y: number, w: number): ImageObj {
    const bad = unsupportedImageMessage(data);
    if (bad) throw new EngineError("INVALID", bad);
    let img: mupdf.Image;
    try {
      img = new mupdf.Image(data);
    } catch {
      throw new EngineError("INVALID", "Bu görsel okunamadı. PNG veya JPG kullanın.");
    }
    this.beforeMutation();
    // MuPDF EXIF yönünü uygulamaz: telefon fotoğrafları yan yatmasın diye matrisi biz döndürürüz.
    const o = exifOrientation(data);
    const swap = o >= 5;
    const dw = w, dh = (w * (swap ? img.getWidth() : img.getHeight())) / (swap ? img.getHeight() : img.getWidth());
    const [x0, ax, cx, y0, ay, cy] = orientationMatrix(o);
    this.placeImage(pageIndex, img, [dw * ax, dh * ay, dw * cx, dh * cy, x + dw * x0, y + dh * y0]);
    const all = this.getImages(pageIndex);
    return all[all.length - 1];
  }

  /**
   * Paraf: aynı görseli her sayfanın sağ alt köşesine koyar. Tek geri al adımıdır.
   * Sayfa boyutu ve dönüşü (rotate) ne olursa olsun görünen sağ alt köşeye yerleşir. Yerleştirilen sayfa sayısını döndürür.
   */
  stampInitials(data: Uint8Array, opts: { skipFirst: boolean; width: number; margin: number }): number {
    let img: mupdf.Image;
    try {
      img = new mupdf.Image(data);
    } catch {
      throw new EngineError("INVALID", "Bu görsel okunamadı.");
    }
    this.beforeMutation();
    const w = opts.width, h = (w * img.getHeight()) / img.getWidth();
    let n = 0;
    for (let i = opts.skipFirst ? 1 : 0; i < this.pageCount(); i++) {
      const [x0, y0, x1, y1] = this.page(i).getBounds();
      this.placeImage(i, img, [w, 0, 0, h, x1 - x0 - opts.margin - w, y1 - y0 - opts.margin - h]);
      n++;
    }
    return n;
  }

  /** Mevcut görsele afin dönüşüm uygular (taşı/boyutlandır/döndür): sayfa uzayında `m` ile. */
  transformImage(pageIndex: number, index: number, m: Matrix6): ImageObj | null {
    const found = this.walkImages(pageIndex)[index];
    if (!found) return null;
    this.beforeMutation();
    this.removeImageOnly(pageIndex, found);
    this.placeImage(pageIndex, found.img, mupdf.Matrix.concat(found.ctm, m) as Matrix6, false, found.ref);
    const all = this.getImages(pageIndex);
    return all[all.length - 1] ?? null;
  }

  deleteImage(pageIndex: number, index: number): boolean {
    const found = this.walkImages(pageIndex)[index];
    if (!found) return false;
    this.beforeMutation();
    this.removeImageOnly(pageIndex, found);
    return true;
  }

  /** Görseli yenisiyle değiştirir: eski kutuya orantılı sığdırır, dönüşü kaldırır. */
  replaceImage(pageIndex: number, index: number, data: Uint8Array): ImageObj | null {
    const found = this.walkImages(pageIndex)[index];
    if (!found) return null;
    let img: mupdf.Image;
    try {
      img = new mupdf.Image(data);
    } catch {
      throw new EngineError("INVALID", "Bu görsel okunamadı. PNG veya JPG kullanın.");
    }
    this.beforeMutation();
    this.removeImageOnly(pageIndex, found);
    const [x0, y0, x1, y1] = found.bbox;
    const bw = x1 - x0;
    const bh = y1 - y0;
    const s = Math.min(bw / img.getWidth(), bh / img.getHeight());
    const w = img.getWidth() * s;
    const h = img.getHeight() * s;
    this.placeImage(pageIndex, img, [w, 0, 0, h, x0 + (bw - w) / 2, y0 + (bh - h) / 2]);
    const all = this.getImages(pageIndex);
    return all[all.length - 1];
  }


  // ---------- işaretleme (vurgula / altını çiz / üstünü çiz) ----------
  private authorName = "";
  /** Yeni işaretlemelerde yazar adı olarak kullanılır (boş olabilir). */
  setAuthor(name: string): void {
    this.authorName = name.trim().slice(0, 80);
  }
  private markNew(a: mupdf.PDFAnnotation): void {
    const now = new Date();
    a.setCreationDate(now);
    a.setModificationDate(now);
    if (this.authorName) a.setAuthor(this.authorName);
  }

  private static readonly MARKUP: string[] = ["Highlight", "Underline", "StrikeOut"];

  /** İki nokta (sayfa uzayı) arasındaki metni işaretler. Seçilen metin yoksa 0 döner. */
  addMarkup(pageIndex: number, type: MarkupType, p: [number, number], q: [number, number], color: RGB): number {
    const quads = this.selectQuads(pageIndex, p, q);
    if (!quads.length) return 0;
    this.beforeMutation();
    const page = this.page(pageIndex);
    const a = page.createAnnotation(type);
    a.setQuadPoints(quads);
    a.setColor(color);
    if (type === "Highlight") a.setOpacity(0.45);
    this.markNew(a);
    a.update();
    return quads.length;
  }

  /**
   * Sürüklenen iki nokta arasındaki yazının alanları (satır başına bir dörtgen). Seçim ekranda GÖRÜNEN konuma göre
   * yapılır: içerik akışı sırasına göre seçmek, tek satırlık sürüklemede sayfanın başka yerlerini de boyuyordu.
   * Çapraz yazılar (filigran) seçime girmez.
   */
  private selectQuads(pageIndex: number, p: [number, number], q: [number, number]): mupdf.Quad[] {
    type Ch = { line: number; x0: number; y0: number; x1: number; y1: number };
    const chars: Ch[] = [];
    let line = 0, skip = false;
    this.page(pageIndex).toStructuredText("").walk({
      beginLine: (_b, _w, dir) => { line++; skip = isSkewed(dir[0], dir[1]); },
      onChar: (c, _o, _f, _s, quad) => {
        if (skip || !c.trim()) return;
        const xs = [quad[0], quad[2], quad[4], quad[6]], ys = [quad[1], quad[3], quad[5], quad[7]];
        chars.push({ line, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) });
      },
    });
    const dist = (c: Ch, [x, y]: [number, number]) => Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), 3 * Math.max(c.y0 - y, 0, y - c.y1));
    const near = (pt: [number, number]) => chars.reduce<Ch | null>((best, c) => (!best || dist(c, pt) < dist(best, pt) ? c : best), null);
    const [top, bottom] = p[1] <= q[1] ? [p, q] : [q, p];
    const a = near(top), b = near(bottom);
    if (!a || !b || (dist(a, top) > 24 && dist(b, bottom) > 24)) return [];
    const mid = (c: Ch) => (c.y0 + c.y1) / 2;
    const sameRow = (c: Ch, r: Ch) => Math.abs(mid(c) - mid(r)) < (r.y1 - r.y0) * 0.6;
    const span = (n: number) => chars.filter((c) => c.line === n);
    const colX0 = Math.min(...span(a.line).map((c) => c.x0), ...span(b.line).map((c) => c.x0));
    const colX1 = Math.max(...span(a.line).map((c) => c.x1), ...span(b.line).map((c) => c.x1));
    const cx = (c: Ch) => (c.x0 + c.x1) / 2;
    const picked = chars.filter((c) => {
      if (sameRow(a, b)) return sameRow(c, a) && cx(c) >= Math.min(p[0], q[0]) && cx(c) <= Math.max(p[0], q[0]);
      if (sameRow(c, a)) return cx(c) >= top[0] && cx(c) <= colX1;
      if (sameRow(c, b)) return cx(c) <= bottom[0] && cx(c) >= colX0;
      return mid(c) > mid(a) && mid(c) < mid(b) && cx(c) >= colX0 && cx(c) <= colX1;
    });
    const rows = new Map<number, Ch>();
    for (const c of picked) {
      const r = rows.get(c.line);
      if (!r) rows.set(c.line, { ...c });
      else { r.x0 = Math.min(r.x0, c.x0); r.y0 = Math.min(r.y0, c.y0); r.x1 = Math.max(r.x1, c.x1); r.y1 = Math.max(r.y1, c.y1); }
    }
    return [...rows.values()].map((r) => [r.x0, r.y0, r.x1, r.y0, r.x0, r.y1, r.x1, r.y1] as mupdf.Quad);
  }

  getMarkups(pageIndex: number): MarkupObj[] {
    const out: MarkupObj[] = [];
    this.page(pageIndex)
      .getAnnotations()
      .forEach((a, index) => {
        const type = a.getType();
        if (!PdfEngine.MARKUP.includes(type)) return;
        const c = a.getColor();
        out.push({
          index,
          type: type as MarkupType,
          color: c.length >= 3 ? ([c[0], c[1], c[2]] as RGB) : ([1, 1, 0] as RGB),
          rects: a.getQuadPoints().map((qd) => {
            const xs = [qd[0], qd[2], qd[4], qd[6]];
            const ys = [qd[1], qd[3], qd[5], qd[7]];
            return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as Rect;
          }),
        });
      });
    return out;
  }

  deleteMarkup(pageIndex: number, index: number): boolean {
    const page = this.page(pageIndex);
    const a = page.getAnnotations()[index];
    if (!a || !PdfEngine.MARKUP.includes(a.getType())) return false;
    this.beforeMutation();
    const page2 = this.page(pageIndex);
    page2.deleteAnnotation(page2.getAnnotations()[index]);
    page2.update();
    return true;
  }





  // ---------- şekiller, metin kutusu yorumu, yorum listesi ----------
  private static readonly COMMENT_TYPES = ["Highlight", "Underline", "StrikeOut", "Text", "FreeText", "Ink", "Square", "Circle", "Line"];
  private static readonly TEXT_MARKUPS = ["Highlight", "Underline", "StrikeOut"];

  /** Dikdörtgen, elips, çizgi veya ok ekler. p,q: sürükleme başı/sonu (sayfa uzayı, y aşağı). Annotation sırasını döndürür. */
  addShape(pageIndex: number, kind: ShapeKind, p: [number, number], q: [number, number], stroke: RGB, fill: RGB | null, width: number): number {
    this.beforeMutation();
    const page = this.page(pageIndex);
    const a = page.createAnnotation(kind === "Arrow" ? "Line" : kind);
    if (kind === "Line" || kind === "Arrow") {
      a.setLine(p, q);
      a.setLineEndingStyles("None", kind === "Arrow" ? "OpenArrow" : "None");
    } else {
      const pad = width / 2;
      a.setRect([Math.min(p[0], q[0]) - pad, Math.min(p[1], q[1]) - pad, Math.max(p[0], q[0]) + pad, Math.max(p[1], q[1]) + pad]);
      if (fill) a.setInteriorColor(fill);
    }
    a.setColor(stroke);
    a.setBorderWidth(width);
    this.markNew(a);
    a.update();
    return page.getAnnotations().length - 1;
  }

  /** Sayfada görünür yorum metin kutusu (FreeText annotation). rect: sayfa uzayı, y aşağı. */
  addFreeText(pageIndex: number, rect: Rect, text: string, size: number, color: RGB): number {
    this.beforeMutation();
    const page = this.page(pageIndex);
    const a = page.createAnnotation("FreeText");
    a.setRect(rect);
    a.setContents(text);
    a.setDefaultAppearance("Helv", size, color);
    this.markNew(a);
    a.update();
    return page.getAnnotations().length - 1;
  }

  /** Tüm sayfalardaki yorumlanabilir işaretlemeler (başka programlardan gelenler dahil). */
  listComments(): CommentObj[] {
    const out: CommentObj[] = [];
    for (let p = 0; p < this.pageCount(); p++) out.push(...this.listPageComments(p));
    return out;
  }

  listPageComments(p: number): CommentObj[] {
    const out: CommentObj[] = [];
    {
      this.page(p)
        .getAnnotations()
        .forEach((a, index) => {
          const type = a.getType();
          if (!PdfEngine.COMMENT_TYPES.includes(type)) return;
          const c = a.getColor();
          const ic = a.hasInteriorColor() ? a.getInteriorColor() : [];
          let date = "";
          try {
            const d = a.getModificationDate() ?? a.getCreationDate();
            if (d && !Number.isNaN(d.getTime())) date = d.toISOString();
          } catch {
            /* tarih yok */
          }
          let rect = a.getBounds() as Rect;
          if (PdfEngine.TEXT_MARKUPS.includes(type)) {
            const qs = a.getQuadPoints();
            if (qs.length) {
              const xs = qs.flatMap((q) => [q[0], q[2], q[4], q[6]]), ys = qs.flatMap((q) => [q[1], q[3], q[5], q[7]]);
              rect = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
            }
          }
          out.push({
            page: p,
            index,
            type,
            author: a.hasAuthor() ? a.getAuthor() : "",
            date,
            contents: a.getContents() ?? "",
            rect,
            color: c.length >= 3 ? ([c[0], c[1], c[2]] as RGB) : c.length === 1 ? ([c[0], c[0], c[0]] as RGB) : ([0, 0, 0] as RGB),
            fill: ic.length >= 3 ? ([ic[0], ic[1], ic[2]] as RGB) : null,
            movable: !PdfEngine.TEXT_MARKUPS.includes(type),
          });
        });
    }
    return out;
  }

  private commentAt(pageIndex: number, index: number): mupdf.PDFAnnotation | null {
    const a = this.page(pageIndex).getAnnotations()[index];
    return a && PdfEngine.COMMENT_TYPES.includes(a.getType()) ? a : null;
  }

  deleteComment(pageIndex: number, index: number): boolean {
    if (!this.commentAt(pageIndex, index)) return false;
    this.beforeMutation();
    const page = this.page(pageIndex);
    page.deleteAnnotation(page.getAnnotations()[index]);
    page.update();
    return true;
  }

  /** İşaretlemeyi (dx,dy) kadar taşır (sayfa uzayı). Metin vurguları taşınmaz (metne bağlıdır). */
  moveComment(pageIndex: number, index: number, dx: number, dy: number): boolean {
    const probe = this.commentAt(pageIndex, index);
    if (!probe || PdfEngine.TEXT_MARKUPS.includes(probe.getType())) return false;
    this.beforeMutation();
    const a = this.commentAt(pageIndex, index)!;
    const t = a.getType();
    if (t === "Ink") a.setInkList(a.getInkList().map((s) => s.map(([x, y]) => [x + dx, y + dy] as [number, number])));
    else if (t === "Line") {
      const [p, q] = a.getLine();
      a.setLine([p[0] + dx, p[1] + dy], [q[0] + dx, q[1] + dy]);
    } else {
      const r = a.getRect();
      a.setRect([r[0] + dx, r[1] + dy, r[2] + dx, r[3] + dy]);
    }
    a.setModificationDate(new Date());
    a.update();
    return true;
  }

  /** Çizgi/dolgu rengini değiştirir. `fill`: undefined = dokunma, null = dolguyu kaldır. */
  recolorComment(pageIndex: number, index: number, color: RGB, fill?: RGB | null): boolean {
    if (!this.commentAt(pageIndex, index)) return false;
    this.beforeMutation();
    const a = this.commentAt(pageIndex, index)!;
    a.setColor(color);
    if (fill && a.hasInteriorColor()) a.setInteriorColor(fill);
    else if (fill === null && a.hasInteriorColor()) a.setInteriorColor([]);
    if (a.getType() === "FreeText") {
      const da = a.getDefaultAppearance();
      a.setDefaultAppearance(da.font, da.size, color);
    }
    a.setModificationDate(new Date());
    a.update();
    return true;
  }

  setCommentText(pageIndex: number, index: number, text: string): boolean {
    if (!this.commentAt(pageIndex, index)) return false;
    this.beforeMutation();
    const a = this.commentAt(pageIndex, index)!;
    a.setContents(text);
    a.setModificationDate(new Date());
    a.update();
    return true;
  }

  /** İşaretlemeleri sayfa içeriğine işler ("Kalıcı hale getir"): artık düzenlenemez/silinemez. Form alanlarına dokunmaz. */
  flattenAnnotations(): void {
    this.beforeMutation();
    this.d().bake(true, false);
    // bake, canlı sayfa nesnelerine değil kaydedilen çıktıya yansır: belgeyi kendi çıktısından yeniden aç.
    this.restore(this.snapshot());
  }

  // ---------- OCR: ön işleme ----------
  /** Sayfayı OCR için gri tonda çizer; isteğe bağlı eğiklik düzeltme ve arka plan temizliği uygular. PNG döndürür. */
  renderForOcr(pageIndex: number, scale: number, o: OcrPrepOptions): OcrPrepResult {
    const page = this.page(pageIndex);
    const pix = page.toPixmap([scale, 0, 0, scale, 0, 0], mupdf.ColorSpace.DeviceGray, false, true);
    const w = pix.getWidth(), h = pix.getHeight(), stride = pix.getStride();
    const src = pix.getPixels();
    let g: Gray = { data: new Uint8Array(w * h), width: w, height: h };
    for (let y = 0; y < h; y++) g.data.set(src.subarray(y * stride, y * stride + w), y * w);
    pix.destroy();
    let deskewDeg = 0;
    if (o.deskew) {
      const a = estimateTextSkew(g);
      if (a) {
        // Metin a° eğikse içeriği −a° döndürerek düzeltiriz
        deskewDeg = -a;
        g = rotateGray(g, deskewDeg);
      }
    }
    if (o.clean) g = binarizeLocal(g);
    const out = new mupdf.Pixmap(mupdf.ColorSpace.DeviceGray, [0, 0, g.width, g.height], false);
    const dst = out.getPixels();
    const ostride = out.getStride();
    for (let y = 0; y < g.height; y++) dst.set(g.data.subarray(y * g.width, (y + 1) * g.width), y * ostride);
    const png = out.asPNG().slice();
    out.destroy();
    return { png, width: g.width, height: g.height, deskewDeg };
  }

  // ---------- 7b: taranmış sayfada metin değiştirme ----------
  /** Seçili bölgenin arka plan ve mürekkep rengini sayfa görüntüsünden kestirir. */
  private sampleRegion(pageIndex: number, rect: Rect): { bg: RGB; ink: RGB } {
    const page = this.page(pageIndex);
    const sc = 2;
    const [x0, y0, x1, y1] = rect;
    const pix = page.toPixmap([sc, 0, 0, sc, 0, 0], mupdf.ColorSpace.DeviceRGB, false, true);
    const w = pix.getWidth(), h = pix.getHeight(), st = pix.getStride(), px = pix.getPixels();
    const bgBuckets = new Map<number, { n: number; r: number; g: number; b: number }>();
    const lum: number[] = [];
    const pts: [number, number, number][] = [];
    for (let y = Math.max(0, Math.floor(y0 * sc)); y < Math.min(h, Math.ceil(y1 * sc)); y++)
      for (let x = Math.max(0, Math.floor(x0 * sc)); x < Math.min(w, Math.ceil(x1 * sc)); x++) {
        const i = y * st + x * 3;
        const r = px[i], g = px[i + 1], b = px[i + 2];
        const l = 0.299 * r + 0.587 * g + 0.114 * b;
        lum.push(l);
        pts.push([r, g, b]);
        const key = (r >> 4) * 256 + (g >> 4) * 16 + (b >> 4);
        const e = bgBuckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
        e.n++; e.r += r; e.g += g; e.b += b;
        bgBuckets.set(key, e);
      }
    pix.destroy();
    if (!pts.length) return { bg: [1, 1, 1], ink: [0, 0, 0] };
    let best = { n: 0, r: 255, g: 255, b: 255 };
    for (const e of bgBuckets.values()) if (e.n > best.n) best = e;
    const bg: RGB = [best.r / best.n / 255, best.g / best.n / 255, best.b / best.n / 255];
    const sorted = [...lum].sort((a, b) => a - b);
    const thr = sorted[Math.floor(sorted.length * 0.05)] ?? 0;
    let n = 0, r = 0, g = 0, b = 0;
    pts.forEach((p, i) => { if (lum[i] <= thr + 8) { n++; r += p[0]; g += p[1]; b += p[2]; } });
    const ink: RGB = n ? [r / n / 255, g / n / 255, b / n / 255] : [0, 0, 0];
    // mürekkep arka plandan belirgin koyu değilse siyaha çek
    const dark = (c: RGB) => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
    return { bg, ink: dark(bg) - dark(ink) < 0.25 ? [0, 0, 0] : ink };
  }

  /**
   * Taranmış (resim) sayfada seçilen bölgeyi arka plan renginde örter ve yerine yeni metin yazar.
   * Örtülen bölgedeki OCR görünmez metni de yeni metinle birlikte kalır; arama için yeni metin eklenir.
   */
  async replaceScannedText(pageIndex: number, rect: Rect, text: string, sizeHint?: number): Promise<EditResult> {
    if (!text.trim()) throw new Error("Yeni metin boş");
    this.beforeMutation();
    try {
      const doc = this.d();
      const page = this.page(pageIndex);
      const [x0, y0, x1, y1] = rect;
      const { bg, ink } = this.sampleRegion(pageIndex, rect);
      const inv = mupdf.Matrix.invert(page.getTransform());
      const [a, b, c, d2, e, f] = inv;
      // Dikdörtgenin PDF uzayındaki sınır kutusu (sayfa dönüşü olsa da doğru)
      const corners = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [a * x + c * y + e, b * x + d2 * y + f]);
      const xs = corners.map((q) => q[0]), ys = corners.map((q) => q[1]);
      const ops = `q ${bg.map((v) => v.toFixed(3)).join(" ")} rg ${Math.min(...xs).toFixed(2)} ${Math.min(...ys).toFixed(2)} ${(Math.max(...xs) - Math.min(...xs)).toFixed(2)} ${(Math.max(...ys) - Math.min(...ys)).toFixed(2)} re f Q`;
      this.appendContent(page, doc.addStream(ops, {}));
      const h = y1 - y0;
      const size = Math.max(6, Math.min(48, sizeHint ?? h * 0.78));
      const style: TextStyle = { fontKey: "carlito", size, color: ink, bold: false, italic: false, align: "left", lineHeight: 1.2 };
      return await this.writeText(pageIndex, x0, y0 + h * 0.78, Math.max(20, x1 - x0), text, style);
    } catch (e) {
      this.undo();
      this.redoStack.pop();
      throw e;
    }
  }

  // ---------- OCR: görünmez metin katmanı ----------
  /** Tanınan kelimeleri görünmez (Tr 3) metin olarak ekler: sayfa aynı görünür, ama aranır ve seçilir. Tek geri al adımı. */
  async addOcrLayer(pages: OcrPage[]): Promise<number> {
    const todo = pages.filter((p) => p.words.some((w) => w.text.trim()));
    if (!todo.length) return 0;
    this.beforeMutation();
    try {
      const doc = this.d();
      const { font, ref } = await this.getFont("sans", false, false);
      let count = 0;
      for (const { page: pi, words } of todo) {
        const page = this.page(pi);
        const inv = mupdf.Matrix.invert(page.getTransform());
        const res = this.ownResources(page);
        let fonts = res.get("Font");
        if (fonts.isNull()) { fonts = doc.newDictionary(); res.put("Font", fonts); }
        const ocrName = freshName(fonts, "FOcr", doc.countObjects());
        fonts.put(ocrName, ref);
        let ops = `q BT 3 Tr /${ocrName} 10 Tf\n`;
        for (const w of words) {
          const text = w.text.trim();
          if (!text) continue;
          const [x0, y0, x1, y1] = w.bbox;
          const h = Math.max(1, y1 - y0);
          const size = h * 0.8;
          const natural = this.measure(font, text, size);
          if (natural <= 0 || x1 - x0 <= 0) continue;
          const tz = Math.max(10, Math.min(400, ((x1 - x0) / natural) * 100));
          const hex = [...text + " "].map((ch) => font.encodeCharacter(ch.codePointAt(0)!).toString(16).padStart(4, "0")).join("");
          const tm = mupdf.Matrix.concat([1, 0, 0, -1, x0, y1 - h * 0.2], inv).map((n) => +n.toFixed(4)).join(" ");
          ops += `/${ocrName} ${size.toFixed(2)} Tf ${tz.toFixed(1)} Tz ${tm} Tm <${hex}> Tj\n`;
          count++;
        }
        ops += "ET Q";
        this.appendContent(page, doc.addStream(ops, {}));
      }
      return count;
    } catch (e) {
      this.undo();
      this.redoStack.pop();
      throw e;
    }
  }

  /** Seçilebilir metni olmayan (büyük olasılıkla taranmış) sayfaların 0 tabanlı sırası. */
  pagesWithoutText(): number[] {
    const out: number[] = [];
    for (let i = 0; i < this.pageCount(); i++) if (this.pageText(i).trim().length <= 5) out.push(i);
    return out;
  }

  // ---------- serbest çizim (Ink) ----------
  /** Her fırça darbesi bir nokta dizisi (sayfa uzayı, y aşağı). Eklenen çizimin annotation sırasını döndürür; boşsa -1. */
  addInk(pageIndex: number, strokes: [number, number][][], color: RGB, width: number): number {
    const st = strokes.filter((s) => s.length > 0).map((s) => (s.length === 1 ? [s[0], [s[0][0] + 0.01, s[0][1]]] : s) as [number, number][]);
    if (!st.length) return -1;
    this.beforeMutation();
    const page = this.page(pageIndex);
    const a = page.createAnnotation("Ink");
    a.setInkList(st);
    a.setColor(color);
    a.setBorderWidth(width);
    this.markNew(a);
    a.update();
    return page.getAnnotations().length - 1;
  }

  getInks(pageIndex: number): InkObj[] {
    const out: InkObj[] = [];
    this.page(pageIndex)
      .getAnnotations()
      .forEach((a, index) => {
        if (a.getType() !== "Ink") return;
        const c = a.getColor();
        const strokes = a.getInkList() as [number, number][][];
        const width = a.getBorderWidth();
        const xs = strokes.flat().map((p) => p[0]), ys = strokes.flat().map((p) => p[1]);
        const pad = width / 2;
        out.push({
          index,
          color: c.length >= 3 ? ([c[0], c[1], c[2]] as RGB) : ([0, 0, 0] as RGB),
          width,
          strokes,
          rect: [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad],
        });
      });
    return out;
  }

  deleteInk(pageIndex: number, index: number): boolean {
    const a = this.page(pageIndex).getAnnotations()[index];
    if (!a || a.getType() !== "Ink") return false;
    this.beforeMutation();
    const page = this.page(pageIndex);
    page.deleteAnnotation(page.getAnnotations()[index]);
    page.update();
    return true;
  }

  // ---------- yapışkan not ----------
  static readonly NOTE_SIZE = 22;

  private noteAt(page: mupdf.PDFPage, index: number): mupdf.PDFAnnotation | null {
    const a = page.getAnnotations()[index];
    return a && a.getType() === "Text" ? a : null;
  }

  /** (x,y) = simgenin sol üst köşesi (sayfa uzayı, y aşağı). Eklenen notun annotation sırasını döndürür. */
  addNote(pageIndex: number, x: number, y: number, text: string, color: RGB = [1, 0.9, 0.2]): number {
    this.beforeMutation();
    const page = this.page(pageIndex);
    const a = page.createAnnotation("Text");
    const n = PdfEngine.NOTE_SIZE;
    a.setIcon("Note");
    a.setColor(color);
    a.setContents(text);
    a.setRect([x, y, x + n, y + n]);
    this.markNew(a);
    a.update();
    return page.getAnnotations().length - 1;
  }

  getNotes(pageIndex: number): NoteObj[] {
    const out: NoteObj[] = [];
    this.page(pageIndex)
      .getAnnotations()
      .forEach((a, index) => {
        if (a.getType() !== "Text") return;
        const c = a.getColor();
        out.push({ index, text: a.getContents(), color: c.length >= 3 ? ([c[0], c[1], c[2]] as RGB) : ([1, 0.9, 0.2] as RGB), rect: a.getRect() as Rect });
      });
    return out;
  }

  setNoteText(pageIndex: number, index: number, text: string): boolean {
    if (!this.noteAt(this.page(pageIndex), index)) return false;
    this.beforeMutation();
    const a = this.noteAt(this.page(pageIndex), index)!;
    a.setContents(text);
    a.setModificationDate(new Date());
    a.update();
    return true;
  }

  moveNote(pageIndex: number, index: number, x: number, y: number): boolean {
    if (!this.noteAt(this.page(pageIndex), index)) return false;
    this.beforeMutation();
    const a = this.noteAt(this.page(pageIndex), index)!;
    const n = PdfEngine.NOTE_SIZE;
    a.setRect([x, y, x + n, y + n]);
    a.update();
    return true;
  }

  deleteNote(pageIndex: number, index: number): boolean {
    if (!this.noteAt(this.page(pageIndex), index)) return false;
    this.beforeMutation();
    const page = this.page(pageIndex);
    page.deleteAnnotation(page.getAnnotations()[index]);
    page.update();
    return true;
  }

  // ---------- form doldurma ----------
  /** Radyo grubunda getValue() tüm grup için aynıdır; kutunun kendi durumu /AS içindedir. */
  private static isOn(w: mupdf.PDFWidget): boolean {
    const as = w.getObject().get("AS");
    return as.isName() ? as.asName() !== "Off" : w.getValue() !== "" && w.getValue() !== "Off";
  }

  getFormFields(pageIndex: number): FormField[] {
    const out: FormField[] = [];
    this.page(pageIndex)
      .getWidgets()
      .forEach((w, index) => {
        let kind: FormField["kind"];
        if (w.isCheckbox()) kind = "checkbox";
        else if (w.isRadioButton()) kind = "radio";
        else if (w.isText()) kind = "text";
        else if (w.isComboBox()) kind = "combo";
        else if (w.isListBox()) kind = "list";
        else return; // düğme, imza alanı vb. desteklenmiyor
        const value = w.getValue();
        out.push({
          index,
          name: w.getName(),
          kind,
          value,
          checked: (kind === "checkbox" || kind === "radio") && PdfEngine.isOn(w),
          rect: w.getRect() as Rect,
          options: kind === "combo" || kind === "list" ? w.getOptions() : [],
          multiline: kind === "text" && w.isMultiline(),
          readOnly: w.isReadOnly(),
          maxLen: kind === "text" ? w.getMaxLen() : 0,
        });
      });
    return out;
  }

  /** Belgedeki form özeti. XFA ise alanlar doldurulamaz (yalnızca AcroForm desteklenir). */
  getFormInfo(): FormInfo {
    let fields = 0, signatures = 0, xfa = false;
    try {
      const af = this.d().getTrailer().get("Root").get("AcroForm");
      xfa = af.isDictionary() && !af.get("XFA").isNull();
    } catch { /* form yok */ }
    for (let i = 0; i < this.pageCount(); i++)
      for (const w of this.page(i).getWidgets()) {
        if (w.getFieldType() === "signature") signatures++;
        else if (w.isCheckbox() || w.isRadioButton() || w.isText() || w.isChoice()) fields++;
      }
    return { fields, signatures, xfa };
  }

  /** Tüm doldurulabilir alanları boşaltır (salt okunurlara dokunmaz). Tek geri al adımı. Dönüş: değişen alan sayısı. */
  clearForm(): number {
    this.beforeMutation();
    let n = 0;
    for (let i = 0; i < this.pageCount(); i++) {
      const page = this.page(i);
      for (const w of page.getWidgets()) {
        if (w.isReadOnly()) continue;
        if (w.isCheckbox() || w.isRadioButton()) {
          if (PdfEngine.isOn(w)) { w.toggle(); n++; }
        } else if (w.isText()) {
          if (w.getValue() !== "") { w.setTextValue(""); n++; }
        } else if (w.isChoice()) {
          if (w.getValue() !== "") { w.setChoiceValue(""); n++; }
        } else continue;
        w.update();
      }
      page.update();
    }
    return n;
  }

  /** Form alanlarını sayfaya işler ve alanları kaldırır ("Formu düzleştir"). Geri alınabilir. */
  flattenForm(): void {
    this.beforeMutation();
    this.d().bake(false, true);
    this.restore(this.snapshot());
  }

  /** (x,y) merkezli ✓ veya ✗ işareti çizer (yazı tipi gerektirmez; Ink yorumu olarak, Yorumlar'da listelenir). */
  addCheckMark(pageIndex: number, kind: "check" | "cross", x: number, y: number, size = 14, color: RGB = [0.05, 0.05, 0.05]): number {
    const r = size / 2;
    const strokes: [number, number][][] =
      kind === "check"
        ? [[[x - r * 0.9, y + r * 0.05], [x - r * 0.3, y + r * 0.75], [x + r, y - r * 0.8]]]
        : [[[x - r * 0.8, y - r * 0.8], [x + r * 0.8, y + r * 0.8]], [[x + r * 0.8, y - r * 0.8], [x - r * 0.8, y + r * 0.8]]];
    return this.addInk(pageIndex, strokes, color, Math.max(1.2, size / 8));
  }

  /** Metin/seçim için string, onay kutusu ve radyo için boolean (radyoda true = bu seçeneği seç). */
  setFormValue(pageIndex: number, index: number, value: string | boolean): void {
    const w0 = this.page(pageIndex).getWidgets()[index];
    if (!w0 || w0.isReadOnly()) throw new Error("form alanı yok veya salt okunur");
    this.beforeMutation();
    const page = this.page(pageIndex);
    const w = page.getWidgets()[index];
    if (w.isCheckbox() || w.isRadioButton()) {
      if (value !== PdfEngine.isOn(w)) w.toggle(); // aynı gruptaki radyolar kendiliğinden kapanır
    } else if (w.isText()) {
      w.setTextValue(String(value));
    } else if (w.isChoice()) {
      w.setChoiceValue(String(value));
    }
    w.update();
    page.update();
  }



  // ---------- sıkıştırma ----------
  /** Hedef çözünürlük (DPI, sayfada görüntülendiği boyuta göre) ve JPEG kalitesi. */
  static readonly LEVELS: Record<CompressLevel, { dpi: number; quality: number }> = {
    light: { dpi: 220, quality: 85 },
    balanced: { dpi: 150, quality: 80 },
    strong: { dpi: 100, quality: 65 },
  };

  /** Her görselin (genişlik×yükseklik anahtarıyla) sayfada ulaştığı EN DÜŞÜK etkin DPI: en büyük gösterim boyutuna göre güvenli. */
  private static effectiveDpis(doc: mupdf.PDFDocument): Map<string, number> {
    const out = new Map<string, number>();
    const n = doc.countPages();
    for (let i = 0; i < n; i++) {
      const page = doc.loadPage(i);
      const dev = new mupdf.Device({
        fillImage: (image, ctm) => {
          const w = image.getWidth(), h = image.getHeight();
          const dw = Math.hypot(ctm[0], ctm[1]), dh = Math.hypot(ctm[2], ctm[3]);
          if (!dw || !dh) return;
          const dpi = Math.max((w * 72) / dw, (h * 72) / dh);
          const k = `${w}x${h}`;
          out.set(k, Math.min(out.get(k) ?? Infinity, dpi));
        },
      });
      try {
        page.run(dev, mupdf.Matrix.identity);
      } catch {
        /* sayfa çizilemedi: o sayfadaki görseller varsayılan sınırla işlenir */
      }
      dev.close();
      dev.destroy();
      page.destroy();
    }
    return out;
  }

  private static imageKey(o: mupdf.PDFObject): string {
    const ks = ["Width", "Height", "BitsPerComponent", "ColorSpace", "Filter", "DecodeParms", "Decode", "SMask", "Mask", "ImageMask", "Intent"];
    return ks.map((k) => `${k}=${o.get(k).toString()}`).join("|");
  }

  /** Birebir aynı görsel verisini taşıyan nesneleri tek nesneye bağlar (kaynak sözlüklerindeki başvurular yönlendirilir; artıklar kayıtta atılır). */
  private static dedupeImages(doc: mupdf.PDFDocument): number {
    let total = 0;
    for (let pass = 0; pass < 3; pass++) {
      const n = doc.countObjects();
      const buckets = new Map<string, { num: number; data: Uint8Array }[]>();
      const map = new Map<number, number>();
      for (let i = 1; i < n; i++) {
        try {
          const o = doc.newIndirect(i);
          if (!o.isStream()) continue;
          const st = o.get("Subtype");
          if (!st.isName() || st.asName() !== "Image") continue;
          const data = o.readRawStream().asUint8Array();
          const key = `${PdfEngine.imageKey(o)}|${data.length}`;
          const list = buckets.get(key) ?? [];
          const same = list.find((c) => c.data.every((v, j) => v === data[j]));
          if (same) map.set(i, same.num);
          else list.push({ num: i, data });
          buckets.set(key, list);
        } catch {
          /* bu nesne atlanır */
        }
      }
      if (!map.size) break;
      const redirect = (dict: mupdf.PDFObject) => {
        if (!dict.isDictionary()) return;
        const todo: [string, number][] = [];
        dict.forEach((v, k) => {
          if (v.isIndirect() && map.has(v.asIndirect())) todo.push([String(k), map.get(v.asIndirect())!]);
        });
        for (const [k, to] of todo) dict.put(k, doc.newIndirect(to));
      };
      for (let i = 1; i < n; i++) {
        try {
          const o = doc.newIndirect(i);
          const xo = o.get("XObject");
          if (xo.isDictionary()) redirect(xo);
          const rx = o.get("Resources").get("XObject");
          if (rx.isDictionary()) redirect(rx);
          if (o.isStream() && o.get("Subtype").isName() && o.get("Subtype").asName() === "Image") {
            const sm = o.get("SMask");
            if (sm.isIndirect() && map.has(sm.asIndirect())) o.put("SMask", doc.newIndirect(map.get(sm.asIndirect())!));
          }
        } catch {
          /* atla */
        }
      }
      total += map.size;
    }
    return total;
  }

  /** Görselleri hedef DPI'ya indirip JPEG olarak yeniden yazar; yalnızca küçülenleri değiştirir. Dönüş: değişen görsel sayısı. */
  private static recompressImages(doc: mupdf.PDFDocument, level: CompressLevel): number {
    const { dpi: target, quality } = PdfEngine.LEVELS[level];
    const dpis = PdfEngine.effectiveDpis(doc);
    let changed = 0;
    const n = doc.countObjects();
    for (let i = 1; i < n; i++) {
      try {
        const obj = doc.newIndirect(i);
        if (!obj.isStream()) continue;
        const sub = obj.get("Subtype");
        if (!sub.isName() || sub.asName() !== "Image") continue;
        if (obj.get("ImageMask").isBoolean?.() && obj.get("ImageMask").asBoolean()) continue;
        const bpc = obj.get("BitsPerComponent");
        if (bpc.isNumber() && bpc.asNumber() === 1) continue;
        const filter = obj.get("Filter");
        if (filter.isName() && ["JBIG2Decode", "CCITTFaxDecode", "JPXDecode"].includes(filter.asName())) continue;
        if (!obj.get("Mask").isNull()) continue; // renk anahtarı maskesi: görünüm bozulabilir
        const rawLen = obj.readRawStream().length;
        const img = doc.loadImage(doc.newIndirect(i));
        const w = img.getWidth(), h = img.getHeight();
        if (w < 64 || h < 64) continue;
        const gray = img.getNumberOfComponents() === 1;
        const dpi = dpis.get(`${w}x${h}`);
        const sc = Math.min(1, dpi ? target / dpi : 1600 / Math.max(w, h));
        const tw = Math.max(1, Math.round(w * sc)), th = Math.max(1, Math.round(h * sc));
        const cs = gray ? mupdf.ColorSpace.DeviceGray : mupdf.ColorSpace.DeviceRGB;
        const pix = new mupdf.Pixmap(cs, [0, 0, tw, th], false);
        pix.clear(255);
        const dev = new mupdf.DrawDevice(mupdf.Matrix.identity, pix);
        dev.fillImage(img, [tw, 0, 0, th, 0, 0], 1); // birim kare -> pikseller (y: görüntü uzayı)
        dev.close();
        const jpg = pix.asJPEG(quality, false).slice();
        pix.destroy();
        if (jpg.length >= rawLen * 0.9) continue; // kazanç yok
        obj.put("Filter", doc.newName("DCTDecode"));
        obj.put("Width", doc.newInteger(tw));
        obj.put("Height", doc.newInteger(th));
        obj.put("BitsPerComponent", doc.newInteger(8));
        obj.put("ColorSpace", doc.newName(gray ? "DeviceGray" : "DeviceRGB"));
        obj.delete("DecodeParms");
        obj.delete("Decode");
        obj.writeRawStream(jpg);
        changed++;
      } catch {
        // tek bir görselde sorun olursa onu atla, belgeyi bozma
      }
    }
    return changed;
  }

  /** PDF /P değeri: seçilen izinler + zorunlu/ayrılmış bitler (erişilebilirlik ve sayfa birleştirme hep açık). */
  private static permBits(p: PermSet): number {
    let v = 0xfffff0c0 | 512 | 1024;
    if (p.print) v |= 4 | 2048;
    if (p.edit) v |= 8;
    if (p.copy) v |= 16;
    if (p.annotate) v |= 32;
    if (p.fillForms) v |= 256;
    return v | 0;
  }

  private static serialize(doc: mupdf.PDFDocument, protection: { user: string; owner: string; perms: PermSet } | null): Uint8Array {
    const enc = protection === null ? "" : `,encrypt=aes-256,user-password=${protection.user},owner-password=${protection.owner},permissions=${PdfEngine.permBits(protection.perms)}`;
    return doc.saveToBuffer("garbage=4,compress" + enc).asUint8Array().slice();
  }

  /** Belgeyi değiştirmeden, seçilen düzeyle kaydedilecek yaklaşık boyutu hesaplar. */
  estimateCompression(level: CompressLevel): CompressResult {
    const before = this.save().length;
    const copy = mupdf.Document.openDocument(this.snapshot(), "application/pdf") as mupdf.PDFDocument;
    const deduped = PdfEngine.dedupeImages(copy);
    const images = PdfEngine.recompressImages(copy, level);
    const after = PdfEngine.serialize(copy, this.protection).length;
    return { before, after: Math.min(after, before), images, deduped };
  }

  /** Sıkıştırır. Hiç kazanç yoksa belge değişmeden kalır (geçmişe adım eklenmez). */
  compress(level: CompressLevel): CompressResult {
    const before = this.save().length;
    this.beforeMutation();
    const deduped = PdfEngine.dedupeImages(this.d());
    const images = PdfEngine.recompressImages(this.d(), level);
    const after = this.save().length;
    if (after >= before) {
      this.undo();
      this.redoStack.pop();
      return { before, after: before, images: 0, deduped: 0 };
    }
    return { before, after, images, deduped };
  }

  // ---------- filigran ve sayfa numarası ----------
  /** Sayfaya (görüntü uzayında, y aşağı) döndürülebilir, saydam metin damgası ekler. */
  private async stamp(pageIndex: number, text: string, o: { size: number; color: [number, number, number]; opacity: number; angle: number; x: number; y: number; anchor: "l" | "c" | "r" | "mid"; bold?: boolean; kind?: StampKind; layer?: StampLayer }): Promise<void> {
    const doc = this.d();
    const page = this.page(pageIndex);
    const { font, ref } = await this.getFont("sans", !!o.bold, false);
    const w = this.measure(font, text, o.size);
    const th = (o.angle * Math.PI) / 180;
    const c = Math.cos(th), s = Math.sin(th);
    const ox = o.anchor === "l" ? 0 : o.anchor === "r" ? -w : -w / 2;
    const oy = o.anchor === "mid" ? -o.size * 0.35 : 0; // yukarı yönde kayma
    // görüntü uzayı: x ekseni (c,-s), yukarı ekseni (-s,-c)
    const px = o.x + ox * c + oy * -s;
    const py = o.y + ox * -s + oy * -c;
    const inv = mupdf.Matrix.invert(page.getTransform());
    const tm = mupdf.Matrix.concat([c, -s, -s, -c, px, py], inv).map((n) => +n.toFixed(4)).join(" ");
    const res = this.ownResources(page);
    let fonts = res.get("Font");
    if (fonts.isNull()) { fonts = doc.newDictionary(); res.put("Font", fonts); }
    const fontName = freshName(fonts, "FSt", doc.countObjects());
    fonts.put(fontName, ref);
    let gs = res.get("ExtGState");
    if (gs.isNull()) { gs = doc.newDictionary(); res.put("ExtGState", gs); }
    const g = doc.newDictionary();
    g.put("ca", doc.newReal(o.opacity));
    g.put("CA", doc.newReal(o.opacity));
    const gsName = freshName(gs, "GSt", doc.countObjects());
    gs.put(gsName, g);
    const hex = [...text].map((ch) => font.encodeCharacter(ch.codePointAt(0)!).toString(16).padStart(4, "0")).join("");
    const [r, gg, b] = o.color;
    const ops = `q /${gsName} gs ${r} ${gg} ${b} rg BT /${fontName} ${o.size} Tf ${tm} Tm <${hex}> Tj ET Q`;
    this.appendStamp(page, ops, o.kind ?? "hf", o.layer ?? "front");
  }

  private static readonly OCG_NAMES: Record<StampKind, string> = { wm: "Tekin Filigran", hf: "Tekin Üst/Alt Bilgi" };

  /** Belgede (yoksa oluşturarak) damga türüne ait isteğe bağlı içerik grubunu döndürür: Acrobat'ta katman olarak açılıp kapanır. */
  private ocgFor(kind: StampKind): mupdf.PDFObject {
    const doc = this.d();
    const root = doc.getTrailer().get("Root");
    let ocp = root.get("OCProperties");
    if (ocp.isNull()) { ocp = doc.newDictionary(); root.put("OCProperties", ocp); }
    let list = ocp.get("OCGs");
    if (list.isNull()) { list = doc.newArray(); ocp.put("OCGs", list); }
    const name = PdfEngine.OCG_NAMES[kind];
    for (let i = 0; i < list.length; i++) {
      const g = list.get(i);
      if (g.get("Name").isString() && [name, name.replace("Tekin", "Sıddık")].includes(g.get("Name").asString())) return g; // eski belgelerdeki ad da tanınır
    }
    const g = doc.newDictionary();
    g.put("Type", doc.newName("OCG"));
    g.put("Name", doc.newString(name));
    const ref = doc.addObject(g);
    list.push(ref);
    let d = ocp.get("D");
    if (d.isNull()) { d = doc.newDictionary(); ocp.put("D", d); }
    return ref;
  }

  /** Sayfanın kaynak sözlüğü (kalıtımlıysa ata sayfadan kopyalanır, böylece özgün içerik bozulmaz). */
  private ownResources(page: mupdf.PDFPage): mupdf.PDFObject {
    const doc = this.d();
    const pageObj = page.getObject();
    let res = pageObj.get("Resources");
    if (res.isNull()) {
      let p = pageObj.get("Parent");
      while (!p.isNull() && p.get("Resources").isNull()) p = p.get("Parent");
      res = doc.newDictionary();
      if (!p.isNull()) {
        const inh = p.get("Resources");
        inh.forEach((v: mupdf.PDFObject, k: string | number) => res.put(String(k), v));
      }
      pageObj.put("Resources", res);
    }
    return res;
  }

  /**
   * Damga içeriğini sayfaya ekler. Her damga akışı kaldırılabilsin diye gizli bir işaret satırı taşır ve
   * isteğe bağlı içerik grubuna bağlanır. `back`: özgün içeriğin altına (önüne eklenir).
   */
  private appendStamp(page: mupdf.PDFPage, ops: string, kind: StampKind, layer: StampLayer): void {
    const doc = this.d();
    const res = this.ownResources(page);
    let props = res.get("Properties");
    if (props.isNull()) { props = doc.newDictionary(); res.put("Properties", props); }
    const ocName = kind === "wm" ? "SidWM" : "SidHF";
    props.put(ocName, this.ocgFor(kind));
    const body = `%SIDDIK:${kind}\n/OC /${ocName} BDC\n${ops}\nEMC\n`;
    this.appendContent(page, doc.addStream(body, {}), layer);
  }

  /** Bu motorun eklediği damga akışlarını sayar (sayfa sayısı olarak). */
  countStamps(): StampCounts {
    const out: StampCounts = { wm: 0, hf: 0 };
    for (let i = 0; i < this.pageCount(); i++) {
      const c = this.page(i).getObject().get("Contents");
      if (!c.isArray()) continue;
      const seen = new Set<StampKind>();
      for (let j = 0; j < c.length; j++) {
        const k = PdfEngine.stampKindOf(c.get(j));
        if (k) seen.add(k);
      }
      for (const k of seen) out[k]++;
    }
    return out;
  }

  private static stampKindOf(s: mupdf.PDFObject): StampKind | null {
    try {
      if (!s.isStream()) return null;
      const head = s.readStream().asString().slice(0, 16);
      const m = /^%SIDDIK:(wm|hf)/.exec(head);
      return m ? (m[1] as StampKind) : null;
    } catch {
      return null;
    }
  }

  /** Filigranı / üst-alt bilgiyi / ikisini de kaldırır. Dönüş: temizlenen akış sayısı. Geri alınabilir. */
  removeStamps(kind: StampKind | "all"): number {
    this.beforeMutation();
    const doc = this.d();
    let n = 0;
    for (let i = 0; i < this.pageCount(); i++) {
      const pageObj = this.page(i).getObject();
      const c = pageObj.get("Contents");
      if (!c.isArray()) continue;
      const keep = doc.newArray();
      let removed = 0;
      for (let j = 0; j < c.length; j++) {
        const item = c.get(j);
        const k = PdfEngine.stampKindOf(item);
        if (k && (kind === "all" || k === kind)) removed++;
        else keep.push(item);
      }
      if (removed) { pageObj.put("Contents", keep); n += removed; }
    }
    if (!n) { this.undo(); this.redoStack.pop(); }
    return n;
  }

  /** Görsel (PNG/JPG) filigran: ortalanır, saydam, döndürülebilir. */
  addImageWatermark(pages: number[], data: Uint8Array, o: ImageWatermarkOptions): void {
    if (!pages.length) return;
    let img: mupdf.Image;
    try {
      img = new mupdf.Image(data);
    } catch {
      throw new EngineError("INVALID", "Bu görsel okunamadı. PNG veya JPG kullanın.");
    }
    this.beforeMutation();
    try {
      const doc = this.d();
      const ref = doc.addImage(img);
      const th = (o.angle * Math.PI) / 180;
      const c = Math.cos(th), s = Math.sin(th);
      for (const p of pages) {
        const page = this.page(p);
        const [x0, y0, x1, y1] = page.getBounds();
        const w = (x1 - x0) * Math.min(1, Math.max(0.05, o.scale));
        const h = (w * img.getHeight()) / img.getWidth();
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        const m: [number, number, number, number, number, number] = [w * c, -w * s, -h * s, -h * c, cx - 0.5 * w * c + 0.5 * h * s, cy + 0.5 * w * s + 0.5 * h * c];
        const tm = mupdf.Matrix.concat(m, mupdf.Matrix.invert(page.getTransform())).map((n) => +n.toFixed(4)).join(" ");
        const res = this.ownResources(page);
        let xo = res.get("XObject");
        if (xo.isNull()) { xo = doc.newDictionary(); res.put("XObject", xo); }
        const imName = freshName(xo, "ImSt", doc.countObjects());
        xo.put(imName, ref);
        let gs = res.get("ExtGState");
        if (gs.isNull()) { gs = doc.newDictionary(); res.put("ExtGState", gs); }
        const g = doc.newDictionary();
        g.put("ca", doc.newReal(o.opacity));
        g.put("CA", doc.newReal(o.opacity));
        const gsName = freshName(gs, "GSt", doc.countObjects());
        gs.put(gsName, g);
        this.appendStamp(page, `q /${gsName} gs ${tm} cm /${imName} Do Q`, "wm", o.layer);
      }
    } catch (e) {
      this.undo();
      this.redoStack.pop();
      throw e;
    }
  }

  /** {sayfa} {toplam} {tarih} {dosyaadı} değişkenlerini çözer ({n}/{N} eski adlar da geçerlidir). */
  static expandVars(t: string, v: { page: number; total: number; date: string; fileName: string }): string {
    return t
      .replaceAll("{sayfa}", String(v.page)).replaceAll("{n}", String(v.page))
      .replaceAll("{toplam}", String(v.total)).replaceAll("{N}", String(v.total))
      .replaceAll("{tarih}", v.date).replaceAll("{dosyaadı}", v.fileName).replaceAll("{dosyaadi}", v.fileName);
  }

  /** Üst ve alt bilgi (her biri sol/orta/sağ). Boş alanlar atlanır. */
  async addHeaderFooter(pages: number[], o: HeaderFooterOptions): Promise<void> {
    const any = [...o.header, ...o.footer].some((t) => t.trim());
    if (!pages.length || !any) return;
    this.beforeMutation();
    try {
      const total = this.pageCount();
      const lastNo = total + o.start - 1;
      const m = 28;
      for (const p of pages) {
        if (o.skipFirst && p === 0) continue;
        const [x0, y0, x1, y1] = this.page(p).getBounds();
        const vars = { page: p + o.start, total: lastNo, date: o.date, fileName: o.fileName };
        for (const [row, arr] of [["top", o.header], ["bottom", o.footer]] as const)
          for (let k = 0; k < 3; k++) {
            const raw = arr[k];
            if (!raw.trim()) continue;
            const x = k === 0 ? x0 + m : k === 2 ? x1 - m : (x0 + x1) / 2;
            const y = row === "top" ? y0 + m : y1 - m;
            await this.stamp(p, PdfEngine.expandVars(raw, vars), { size: o.size, color: o.color, opacity: 1, angle: 0, x, y, anchor: k === 0 ? "l" : k === 2 ? "r" : "c", kind: "hf" });
          }
      }
    } catch (e) {
      this.undo();
      this.redoStack.pop();
      throw e;
    }
  }

  async addWatermark(pages: number[], o: WatermarkOptions): Promise<void> {
    if (!o.text.trim() || !pages.length) return;
    this.beforeMutation();
    try {
      for (const p of pages) {
        const [x0, y0, x1, y1] = this.page(p).getBounds();
        await this.stamp(p, o.text, { size: o.size, color: o.color, opacity: o.opacity, angle: o.angle, x: (x0 + x1) / 2, y: (y0 + y1) / 2, anchor: "mid", bold: true, kind: "wm", layer: o.layer });
      }
    } catch (e) {
      this.undo();
      this.redoStack.pop();
      throw e;
    }
  }

  async addPageNumbers(pages: number[], o: PageNumberOptions): Promise<void> {
    if (!pages.length) return;
    this.beforeMutation();
    try {
      const total = this.pageCount();
      for (const p of pages) {
        if (o.skipFirst && p === 0) continue;
        const [x0, y0, x1, y1] = this.page(p).getBounds();
        const m = 28;
        const [v, h] = o.position.split("-") as ["top" | "bottom", "left" | "center" | "right"];
        const x = h === "left" ? x0 + m : h === "right" ? x1 - m : (x0 + x1) / 2;
        const y = v === "top" ? y0 + m : y1 - m;
        const text = o.format.replaceAll("{n}", String(p + o.start)).replaceAll("{N}", String(total + o.start - 1));
        await this.stamp(p, text, { size: o.size, color: o.color, opacity: 1, angle: 0, x, y, anchor: h === "left" ? "l" : h === "right" ? "r" : "c" });
      }
    } catch (e) {
      this.undo();
      this.redoStack.pop();
      throw e;
    }
  }

  // ---------- metin yazma ----------
  private async getFont(key: TextStyle["fontKey"], bold: boolean, italic: boolean) {
    const file = fontFileName(key, bold, italic);
    const ck = file;
    let entry = this.fontCache.get(ck);
    if (!entry) {
      let data = this.fontData.get(file);
      if (!data) {
        data = await this.loadFont(file);
        this.fontData.set(file, data);
      }
      const font = new mupdf.Font(file.replace(".ttf", ""), data);
      entry = { font, ref: this.d().addFont(font) };
      this.fontCache.set(ck, entry);
    }
    return entry;
  }

  /**
   * Orijinal fontu yalnızca güvenle kullanılabiliyorsa döndürür. Font programı subset olabilir (ad
   * öneki olmasa bile). İki yol:
   *  - Type0/Identity-H (CID) fontlar: ToUnicode tablosundan "karakter → CID" çıkarılır ve sayfadaki
   *    gerçek font nesnesi kullanılır; font programında olan her karakter (ö, ü, ı…) doğru yazılır.
   *  - Diğerleri: yeni metindeki her karakter bu fontla sayfada zaten yazılmış olmalı ve fontun
   *    kod tablosunda gerçek bir glif (≠ .notdef) karşılığı bulunmalı.
   */
  private findOriginalFont(pageIndex: number, name: string, text: string): OrigFont | null {
    let found: mupdf.Font | null = null;
    const used = new Set<string>();
    const seen = new Map<string, mupdf.Font[]>();
    // Font nesnesi sayfa yok edilince geçersiz olacağından burada sayfa serbest bırakılmaz (kısa ömürlü).
    this.page(pageIndex).toStructuredText("preserve-spans").walk({
      onChar: (c, _o, font) => {
        if (font.getName() !== name) return;
        if (!found) found = font;
        used.add(c);
        const arr = seen.get(c) ?? [];
        if (arr.length < 6) arr.push(font);
        seen.set(c, arr);
      },
    });
    const f = found as mupdf.Font | null;
    if (!f) return null;
    // Aday PDF font nesnesi, sayfada gerçekten çizilen glifle aynı genişliği veriyor mu? (Aynı adlı nesneler karışabilir.)
    const check = (ch: string, code: number, width: (c: number) => number) => (seen.get(ch) ?? []).some((sf) => Math.abs(sf.advanceGlyph(code) - width(code)) < 0.02);
    const chars = [...text].filter((ch) => /\S/.test(ch));
    const cf = this.codeFontOf(pageIndex, name, f, chars, check);
    if (cf) {
      // Karakter hem font tablosunda olmalı hem de bu fontla bu sayfada gerçekten çizilmiş olmalı (glifin programda bulunduğundan emin olmak için).
      if (chars.every((ch) => cf.cid.has(ch) && used.has(ch))) return { font: f, ...cf };
      return this.findOriginalSet(pageIndex, name, chars, f, check);
    }
    for (const ch of chars) {
      if (!used.has(ch)) return this.findOriginalSet(pageIndex, name, chars, f, check);
      if (f.encodeCharacter(ch.codePointAt(0)!) === 0) return this.findOriginalSet(pageIndex, name, chars, f, check); // font programında bu karakter için glif yok → kutucuk çıkardı
    }
    return { font: f };
  }

  /**
   * Aynı yazı tipi ailesinin (alt küme önekleri hariç) sayfadaki tüm gömülü alt kümeleri taranır; her karakter,
   * onu içeren alt kümeden yazılır. Belge düzenleyicileri çoğu kez her rakama/kelimeye ayrı alt küme verir.
   */
  private findOriginalSet(pageIndex: number, name: string, chars: string[], stextFont: mupdf.Font, check?: (ch: string, code: number, width: (c: number) => number) => boolean): OrigFont | null {
    try {
      const strip = (n: string) => n.replace(/^[A-Z]{6}\+/, "");
      const fonts = this.page(pageIndex).getObject().get("Resources").get("Font");
      if (!fonts || fonts.isNull()) return null;
      const parts: MultiPart[] = [];
      const maps: Map<string, number>[] = [];
      fonts.forEach((val: mupdf.PDFObject) => {
        const d = val.resolve();
        if (!d.get("BaseFont").isName() || strip(d.get("BaseFont").asName()) !== strip(name)) return;
        const tu = d.get("ToUnicode");
        if (tu.isNull() || !tu.isStream()) return;
        const map = parseToUnicode(Buffer.from(tu.readStream().asUint8Array()).toString("latin1"));
        if (!map.size) return;
        const sub = d.get("Subtype").asName();
        if (sub === "Type0") {
          const enc = d.get("Encoding");
          if (!enc.isName() || enc.asName() !== "Identity-H") return;
          const w = cidWidths(d.get("DescendantFonts").get(0).resolve());
          parts.push({ ref: val, bytes: 2, width: w });
          maps.push(map);
        } else if (sub === "TrueType" || sub === "Type1") {
          const first = d.get("FirstChar").asNumber();
          const widths = d.get("Widths");
          if (widths.isNull() || !widths.isArray()) return;
          const w: number[] = [];
          for (let i = 0; i < widths.length; i++) w.push(widths.get(i).asNumber());
          for (const code of map.values()) if (code > 255) return;
          const missing = d.get("FontDescriptor").get("MissingWidth");
          const miss = missing.isNumber() ? missing.asNumber() : 0;
          parts.push({ ref: val, bytes: 1, width: (c) => (c >= first && c - first < w.length ? w[c - first] : miss) / 1000 });
          maps.push(map);
        }
      });
      if (parts.length < 2) return null;
      const pick = new Map<string, { p: number; code: number }>();
      for (const ch of new Set(chars)) {
        const p = maps.findIndex((m, i) => m.has(ch) && (!check || parts[i].bytes === 1 || check(ch, m.get(ch)!, parts[i].width)));
        if (p < 0) return null;
        pick.set(ch, { p, code: maps[p].get(ch)! });
      }
      const sp = maps.findIndex((m) => m.has(" "));
      if (sp >= 0) pick.set(" ", { p: sp, code: maps[sp].get(" ")! });
      return { font: stextFont, multi: { parts, pick, spaceW: sp >= 0 ? parts[sp].width(maps[sp].get(" ")!) : 0.226 } };
    } catch {
      return null;
    }
  }

  /**
   * Sayfa kaynaklarındaki gerçek font nesnesi + ToUnicode'dan çıkarılan karakter→kod tablosu.
   * Type0/Identity-H (2 baytlık CID) ve ToUnicode'lu basit TrueType/Type1 (1 baytlık kod) fontlar desteklenir.
   * Genişlikler PDF'in kendi tablosundan (basit font: Widths; Type0: gömülü program) alınır.
   */
  private codeFontOf(pageIndex: number, name: string, font: mupdf.Font, want?: string[], check?: (ch: string, code: number, width: (c: number) => number) => boolean): { ref: mupdf.PDFObject; cid: Map<string, number>; bytes: 1 | 2; widthOf: (code: number) => number } | null {
    try {
      const fonts = this.page(pageIndex).getObject().get("Resources").get("Font");
      if (!fonts || fonts.isNull()) return null;
      // Aynı BaseFont adını taşıyan birden çok font nesnesi olabilir (ör. TrueType + Type0 sürümü): ToUnicode'lu olanı seç.
      let hit: mupdf.PDFObject | null = null;
      let fallbackHit: mupdf.PDFObject | null = null;
      fonts.forEach((val: mupdf.PDFObject) => {
        const d0 = val.resolve();
        if (!d0.get("BaseFont").isName() || d0.get("BaseFont").asName() !== name) return;
        if (!fallbackHit) fallbackHit = val;
        const t = d0.get("ToUnicode");
        if (!hit && !t.isNull() && t.isStream()) {
          const m = parseToUnicode(Buffer.from(t.readStream().asUint8Array()).toString("latin1"));
          let ok = !want || [...want].every((ch) => m.has(ch));
          if (ok && want && d0.get("Subtype").asName() === "Type0") {
            const df0 = d0.get("DescendantFonts").get(0).resolve();
            const w0 = df0.get("W").isNull() ? null : cidWidths(df0);
            if (w0) ok = [...want].every((ch) => w0.has(m.get(ch)!) && (!check || check(ch, m.get(ch)!, w0)));
          }
          if (ok) hit = val;
        }
      });
      if (!hit && !want) hit = fallbackHit; // doğrulanacak karakter yoksa ilk aday
      if (!hit) return null;
      const d = (hit as mupdf.PDFObject).resolve();
      const tu = d.get("ToUnicode");
      if (tu.isNull() || !tu.isStream()) return null;
      const map = parseToUnicode(Buffer.from(tu.readStream().asUint8Array()).toString("latin1"));
      if (!map.size) return null;
      const sub = d.get("Subtype").asName();
      if (sub === "Type0") {
        const enc = d.get("Encoding");
        if (!enc.isName() || enc.asName() !== "Identity-H") return null;
        // Genişlik PDF'in kendi /W tablosundan: aynı adı taşıyan başka bir alt kümenin font programı yanlış genişlik verebilir.
        const desc = d.get("DescendantFonts");
        const df = desc.isNull() ? null : desc.get(0).resolve();
        const hasW = df && !df.get("W").isNull();
        return { ref: hit, cid: map, bytes: 2, widthOf: hasW ? cidWidths(df) : (c) => font.advanceGlyph(c) };
      }
      if (sub === "TrueType" || sub === "Type1") {
        const first = d.get("FirstChar").asNumber();
        const widths = d.get("Widths");
        if (widths.isNull() || !widths.isArray()) return null;
        const w: number[] = [];
        for (let i = 0; i < widths.length; i++) w.push(widths.get(i).asNumber());
        for (const code of map.values()) if (code > 255) return null;
        const missing = d.get("FontDescriptor").get("MissingWidth");
        const miss = missing.isNumber() ? missing.asNumber() : 0;
        return { ref: hit, cid: map, bytes: 1, widthOf: (c) => (c >= first && c - first < w.length ? w[c - first] : miss) / 1000 };
      }
      return null;
    } catch {
      return null;
    }
  }

  private measure(font: mupdf.Font, text: string, size: number, adv?: (ch: string) => number): number {
    let w = 0;
    for (const ch of text) w += (adv ? adv(ch) : font.advanceGlyph(font.encodeCharacter(ch.codePointAt(0)!))) * size;
    return w;
  }

  private wrap(font: mupdf.Font, text: string, size: number, maxW: number, enc?: (ch: string) => number): { text: string; last: boolean }[] {
    const out: { text: string; last: boolean }[] = [];
    for (const para of text.split("\n")) {
      const start = out.length;
      let cur = "";
      for (const word of para.split(/( )/)) {
        const t = cur + word;
        if (cur && this.measure(font, t.trimEnd(), size, enc) > maxW) {
          out.push({ text: cur.trimEnd(), last: false });
          cur = word.trimStart();
        } else cur = t;
      }
      out.push({ text: cur.trimEnd(), last: true });
      void start;
    }
    return out;
  }

  private async writeText(pageIndex: number, x: number, baseline: number, width: number, text: string, st: TextStyle, orig?: OrigFont | null): Promise<EditResult> {
    const doc = this.d();
    const page = this.page(pageIndex);
    let font: mupdf.Font;
    let ref: mupdf.PDFObject;
    if (orig) {
      font = orig.font;
      ref = orig.ref ?? doc.addFont(orig.font);
    } else ({ font, ref } = await this.getFont(st.fontKey, st.bold, st.italic));
    const multi = orig?.multi;
    const cidMap = orig?.cid;
    const code = (ch: string): number => (cidMap ? (cidMap.get(ch) ?? 0) : font.encodeCharacter(ch.codePointAt(0)!));
    const enc = multi
      ? (ch: string) => {
          const pk = multi.pick.get(ch);
          return pk ? multi.parts[pk.p].width(pk.code) : multi.spaceW;
        }
      : cidMap && orig?.widthOf
        ? (ch: string) => orig.widthOf!(code(ch))
        : undefined;
    const digits = (orig?.bytes ?? 2) * 2;
    const lines = this.wrap(font, text, st.size, width, enc);
    const step = st.size * st.lineHeight;
    const inv = mupdf.Matrix.invert(page.getTransform());

    const res = this.ownResources(page);
    let fonts = res.get("Font");
    if (fonts.isNull()) {
      fonts = doc.newDictionary();
      res.put("Font", fonts);
    }
    // Belge daha önce bu uygulamayla düzenlenmiş olabilir: var olan bir kaynağın adı asla yeniden kullanılmaz.
    const fname = freshName(fonts, "FSd", doc.countObjects());
    if (multi) multi.parts.forEach((pt, i) => fonts.put(`${fname}_${i}`, pt.ref));
    else fonts.put(fname, ref);

    const [r, g, b] = st.color;
    // Sayfanın önceki içeriğinden kalan metin durumu (karakter/sözcük aralığı, yatay ölçek, işleme kipi) sızmasın.
    let ops = `q ${r} ${g} ${b} rg 0 Tc 0 Tw 100 Tz 0 Ts 0 Tr\n`;
    const hexOf = (str: string) => [...str].map((ch) => code(ch).toString(16).padStart(digits, "0")).join("");
    /** Çok alt kümeli yazım: ardışık aynı alt kümeden karakterler bir TJ'de; alt küme değişince Tf değişir. */
    const multiShow = (str: string): string => {
      let out = "";
      let curP = -1;
      let buf = "";
      const flush = () => {
        if (curP >= 0 && buf) out += `/${fname}_${curP} ${st.size} Tf [${buf}] TJ `;
        buf = "";
      };
      for (const ch of str) {
        const pk = multi!.pick.get(ch);
        if (!pk) {
          if (curP < 0) continue;
          buf += ` ${(-multi!.spaceW * 1000).toFixed(1)} `;
          continue;
        }
        if (pk.p !== curP) {
          flush();
          curP = pk.p;
        }
        buf += `<${pk.code.toString(16).padStart(multi!.parts[pk.p].bytes * 2, "0")}>`;
      }
      flush();
      return out;
    };
    const tm = (px: number, py: number) => mupdf.Matrix.concat([1, 0, 0, -1, px, py], inv).map((n) => +n.toFixed(4)).join(" ");
    lines.forEach((l, i) => {
      const ln = l.text;
      if (!ln) return;
      const py = baseline + i * step;
      const w = this.measure(font, ln, st.size, enc);
      const justify = !multi && st.align === "justify" && !l.last && ln.includes(" ");
      const dx = st.align === "center" ? (width - w) / 2 : st.align === "right" ? width - w : 0;
      if (justify) {
        // Gerçek boşluk karakterleri korunur (kopyalama/arama bozulmasın); fazladan boşluk TJ ayarıyla dağıtılır.
        const words = ln.split(" ");
        const spaceW = this.measure(font, " ", st.size, enc);
        const gap = (width - words.reduce((n, wd) => n + this.measure(font, wd, st.size, enc), 0)) / (words.length - 1);
        const adj = (-(gap - spaceW) / st.size) * 1000;
        const parts = words.map((wd, k) => `<${hexOf(k < words.length - 1 ? wd + " " : wd)}>${k < words.length - 1 ? ` ${adj.toFixed(2)} ` : ""}`);
        ops += `BT /${fname} ${st.size} Tf ${tm(x, py)} Tm [${parts.join("")}] TJ ET\n`;
      } else {
        ops += multi ? `BT ${tm(x + dx, py)} Tm ${multiShow(ln)}ET\n` : `BT /${fname} ${st.size} Tf ${tm(x + dx, py)} Tm <${hexOf(ln)}> Tj ET\n`;
      }
      if (st.underline) {
        const uy = py + st.size * 0.12;
        const ux0 = justify ? x : x + dx;
        const ux1 = justify ? x + width : x + dx + w;
        const [ax, ay] = mupdf.Matrix.concat([1, 0, 0, 1, ux0, uy], inv).slice(4);
        const [bx, by] = mupdf.Matrix.concat([1, 0, 0, 1, ux1, uy], inv).slice(4);
        ops += `${r} ${g} ${b} RG ${(st.size / 18).toFixed(2)} w ${ax.toFixed(3)} ${ay.toFixed(3)} m ${bx.toFixed(3)} ${by.toFixed(3)} l S\n`;
      }
    });
    ops += "Q";
    this.appendContent(page, doc.addStream(ops, {}));
    const bottom = baseline + (lines.length - 1) * step + st.size * 0.3;
    return { overflow: false, bottom };
  }

  // ---------- içerik akışı ----------
  private readContents(pageObj: mupdf.PDFObject): string {
    const c = pageObj.get("Contents");
    if (c.isNull()) return "";
    const parts: string[] = [];
    const n = c.isArray() ? c.length : 1;
    for (let i = 0; i < n; i++) parts.push(latin1((c.isArray() ? c.get(i) : c).readStream().asUint8Array()));
    return parts.join("\n");
  }

  private scanHooks(res: mupdf.PDFObject, depth = 0): ScanHooks {
    const alpha = (name: string) => {
      const ca = res.get("ExtGState").get(name.slice(1)).get("ca");
      return ca.isNumber() ? ca.asNumber() : 1;
    };
    return {
      alpha,
      isWatermarkForm: (name, ctm) => {
        if (depth > 2) return false;
        const form = res.get("XObject").get(name.slice(1));
        if (!form.isStream() || !form.get("Subtype").isName() || form.get("Subtype").asName() !== "Form") return false;
        const m = form.get("Matrix");
        const matrix = (m.isArray() ? [0, 1, 2, 3, 4, 5].map((k) => m.get(k).asNumber()) : [...IDENTITY]) as Mat;
        const own = form.get("Resources");
        const r = scan(latin1(form.readStream().asUint8Array()), this.scanHooks(own.isNull() ? res : own, depth + 1), mul(matrix, ctm));
        return r.water > 0 && r.plain === 0;
      },
    };
  }

  /** Sayfanın var olan içeriğini q…Q ile yalıtır: sonradan eklenen metin/görsel, belgenin açık bıraktığı dönüşümden etkilenmez. */
  private isolate(page: mupdf.PDFPage): void {
    const doc = this.d();
    const pageObj = page.getObject();
    const contents = pageObj.get("Contents");
    if (contents.isNull()) return;
    const r = scan(this.readContents(pageObj), { alpha: () => 1 });
    if (!r.leaks) return;
    const arr = doc.newArray();
    arr.push(doc.addStream("q\n".repeat(r.underflow + 1), {}));
    if (contents.isArray()) for (let i = 0; i < contents.length; i++) arr.push(contents.get(i));
    else arr.push(contents);
    arr.push(doc.addStream("\n" + "Q\n".repeat(r.depth + 1), {}));
    pageObj.put("Contents", arr);
  }

  /** İçeriğe yeni akış ekler (önde: en üstte; arkada: en altta). */
  private appendContent(page: mupdf.PDFPage, stream: mupdf.PDFObject, layer: "front" | "back" = "front"): void {
    const doc = this.d();
    this.isolate(page);
    const pageObj = page.getObject();
    const contents = pageObj.get("Contents");
    const arr = doc.newArray();
    if (layer === "back") arr.push(stream);
    if (contents.isArray()) for (let i = 0; i < contents.length; i++) arr.push(contents.get(i));
    else if (!contents.isNull()) arr.push(contents);
    if (layer === "front") arr.push(stream);
    pageObj.put("Contents", arr);
  }

  /**
   * Verilen dikdörtgenlerdeki metni siler. Redaction dikdörtgene değen HER harfi götürdüğü için, üstten geçen
   * filigran (çapraz ya da soluk büyük yazı) önce akıştan çıkarılır, silmeden sonra aynen geri konur.
   */
  private removeText(pageIndex: number, rects: Rect[]): void {
    const doc = this.d();
    let page = this.page(pageIndex);
    const pageObj = page.getObject();
    const res = this.ownResources(page);
    const found = scan(this.readContents(pageObj), this.scanHooks(res));
    const saved = new Map<string, mupdf.PDFObject>();
    if (found.lifted.length) {
      for (const l of found.lifted)
        for (const ref of l.refs) saved.set(ref.kind + ref.name, res.get(ref.kind).get(ref.name.slice(1)));
      pageObj.put("Contents", doc.addStream(fromLatin1(found.rest), {}));
      page = this.page(pageIndex);
    }
    for (const r of rects) {
      const a = page.createAnnotation("Redact");
      a.setRect(r); // stext ile aynı uzay (y aşağı)
    }
    page.applyRedactions(false, mupdf.PDFPage.REDACT_IMAGE_NONE, mupdf.PDFPage.REDACT_LINE_ART_NONE, mupdf.PDFPage.REDACT_TEXT_REMOVE);
    if (!found.lifted.length) return;
    const after = this.ownResources(page);
    let n = 0;
    const put = (kind: ResKind, name: string): string => {
      let dict = after.get(kind);
      if (dict.isNull()) { dict = doc.newDictionary(); after.put(kind, dict); }
      let fresh: string;
      do fresh = `TkW${n++}`; while (!dict.get(fresh).isNull());
      dict.put(fresh, saved.get(kind + name)!);
      return "/" + fresh;
    };
    // arkadakiler ters sırayla en alta eklenir ki kendi aralarındaki sıra korunsun
    const behind = found.lifted.filter((l) => l.behind).reverse();
    for (const l of [...behind, ...found.lifted.filter((l) => !l.behind)]) {
      const tokens = [...l.tokens];
      for (const ref of l.refs) tokens[ref.at] = put(ref.kind, ref.name);
      this.appendContent(page, doc.addStream(fromLatin1("\n" + tokens.join(" ") + "\n"), {}), l.behind ? "back" : "front");
    }
  }

  /** Bir bloğun metnini değiştirir: eski metni siler (görsel/çizgi kalır), yenisini yazar. */
  async editBlock(pageIndex: number, block: TextBlock, newText: string, style: TextStyle, offset?: { dx: number; dy: number }): Promise<EditResult> {
    const locked = lockedReason(block.lines);
    if (locked) throw new EngineError("INVALID", locked);
    this.beforeMutation();
    try {
      let orig: OrigFont | null = null;
      if (style.originalFont) orig = this.findOriginalFont(pageIndex, style.originalFont, newText);
      this.removeText(pageIndex, block.lines.map(eraseBand));
      const first = block.lines[0];
      // Yazı tamamen silindiyse yazılacak bir şey yok: sayfaya boş yazı tipi/akış eklenmez.
      if (!newText.trim()) return { overflow: false, bottom: block.bbox[1], fontFallback: false };
      let width = block.bbox[2] - block.bbox[0];
      if (block.lines.length === 1) {
        // Tek satırlık blok: sayfa sağ kenar boşluğuna kadar genişleyebilir (gereksiz kaydırmayı önler).
        const [x0, , x1] = this.page(pageIndex).getBounds();
        width = Math.max(width, x1 - x0 - 36 - first.x);
      }
      // Ortalı / sağa yaslı / iki yana yaslı blokta hizalama blok kutusuna göre yapılır (ilk satırın başına göre değil).
      let x0 = style.align === "left" ? first.x : block.bbox[0];
      // Yedek yazı tipi biraz daha geniş olabilir: dar hücrelerde gereksiz satır kaydırmayı önlemek için küçük pay.
      if (block.lines.length > 1) {
        const extra = orig ? width * 0.03 + 1.5 : width * 0.15 + 2;
        width += extra;
        if (style.align === "center") x0 -= extra / 2;
        else if (style.align === "right") x0 -= extra;
      }
      const res = await this.writeText(pageIndex, x0 + (offset?.dx ?? 0), first.y + (offset?.dy ?? 0), width, newText, style, orig);
      res.fontFallback = !!style.originalFont && !orig;
      res.overflow = res.bottom > block.bbox[3] + 1;
      return res;
    } catch (e) {
      this.undo();
      this.redoStack.pop();
      throw e;
    }
  }

  async addTextBox(pageIndex: number, x: number, baseline: number, width: number, text: string, style: TextStyle): Promise<EditResult> {
    this.beforeMutation();
    try {
      return await this.writeText(pageIndex, x, baseline, width, text, style);
    } catch (e) {
      this.undo();
      this.redoStack.pop();
      throw e;
    }
  }

  /** Orijinal satırdan varsayılan stil çıkarır. */
  /** Blok için stil: ilk satırın yazı tipi + blokun gerçek hizası ve satır aralığı. */
  styleOfBlock(block: TextBlock): TextStyle & { substituted: boolean } {
    return { ...this.styleOf(block.lines[0]), ...detectLayout(block) };
  }

  styleOf(line: TextLine): TextStyle & { substituted: boolean } {
    const m = matchFont(line.fontName, line.bold, line.italic);
    return { originalFont: line.fontName, fontKey: m.key, size: line.size, color: line.color, bold: m.bold, italic: m.italic, align: "left" as Align, lineHeight: 1.2, substituted: m.substituted };
  }
}
