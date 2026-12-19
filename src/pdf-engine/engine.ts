import * as mupdf from "mupdf";
import { fontFileName, matchFont } from "./font-matcher";
import type { Align, PageInfo, RGB, SearchHit, TextBlock, TextLine, TextStyle, Rect } from "./text-model";
import { trLower } from "./turkish";

export type FontLoader = (fileName: string) => Promise<Uint8Array>;

const HISTORY_LIMIT = 50;

export class EngineError extends Error {
  code: "PASSWORD" | "INVALID" | "NO_DOC";
  constructor(code: "PASSWORD" | "INVALID" | "NO_DOC", message: string) {
    super(message);
    this.code = code;
  }
}

export interface EditResult {
  fontFallback?: boolean; // orijinal font istenmişti ama glif eksik
  overflow: boolean; // metin kutudan taştı, kutu aşağı büyüdü
  bottom: number;
}

export class PdfEngine {
  private doc: mupdf.PDFDocument | null = null;
  private undoStack: Uint8Array[] = [];
  private redoStack: Uint8Array[] = [];
  private fontCache = new Map<string, { font: mupdf.Font; ref: mupdf.PDFObject }>();
  private fontData = new Map<string, Uint8Array>();
  private _dirty = false;

  private loadFont: FontLoader;
  constructor(loadFont: FontLoader) {
    this.loadFont = loadFont;
  }

  // ---------- belge ----------
  open(data: Uint8Array, password?: string): { pageCount: number } {
    let doc: mupdf.Document;
    try {
      doc = mupdf.Document.openDocument(data, "application/pdf");
    } catch {
      throw new EngineError("INVALID", "Bu dosya geçerli bir PDF değil.");
    }
    if (!(doc instanceof mupdf.PDFDocument)) throw new EngineError("INVALID", "Bu dosya geçerli bir PDF değil.");
    if (doc.needsPassword() && !doc.authenticatePassword(password ?? "")) {
      throw new EngineError("PASSWORD", "Bu PDF parola ile korunuyor.");
    }
    this.doc = doc;
    this.undoStack = [];
    this.redoStack = [];
    this.fontCache.clear();
    this._dirty = false;
    return { pageCount: doc.countPages() };
  }

  private d(): mupdf.PDFDocument {
    if (!this.doc) throw new EngineError("NO_DOC", "Açık bir belge yok.");
    return this.doc;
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
    const pix = this.page(i).toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceRGB, false, true);
    return pix.asPNG().slice();
  }

  save(): Uint8Array {
    return this.d().saveToBuffer("garbage=2,compress").asUint8Array().slice();
  }

  // ---------- geri al / yinele ----------
  private snapshot(): Uint8Array {
    return this.d().saveToBuffer("").asUint8Array().slice();
  }
  private beforeMutation(): void {
    this.undoStack.push(this.snapshot());
    if (this.undoStack.length > HISTORY_LIMIT) this.undoStack.shift();
    this.redoStack = [];
    this._dirty = true;
  }
  private restore(data: Uint8Array): void {
    this.doc = mupdf.Document.openDocument(data, "application/pdf") as mupdf.PDFDocument;
    this.fontCache.clear();
    this._dirty = true;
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
    const st = this.page(pageIndex).toStructuredText("preserve-spans");
    const out: { block: number; line: TextLine }[] = [];
    let block = -1;
    let cur: { text: string; x: number; y: number; font: mupdf.Font; size: number; color: RGB; bbox: Rect } | null = null;
    const toRgb = (c: number[]): RGB =>
      c.length >= 3 ? [c[0], c[1], c[2]] : c.length === 1 ? [c[0], c[0], c[0]] : [0, 0, 0];
    st.walk({
      beginTextBlock: () => {
        block++;
      },
      beginLine: (bbox) => {
        cur = { text: "", x: 0, y: 0, font: null as unknown as mupdf.Font, size: 0, color: [0, 0, 0], bbox: [...bbox] as Rect };
      },
      onChar: (c, origin, font, size, _quad, color) => {
        if (!cur) return;
        if (!cur.text) {
          cur.x = origin[0];
          cur.y = origin[1];
          cur.font = font;
          cur.size = size;
          cur.color = toRgb(color as number[]);
        }
        cur.text += c;
      },
      endLine: () => {
        if (cur && cur.text.trim()) {
          const name = cur.font.getName();
          const m = matchFont(name, cur.font.isBold(), cur.font.isItalic());
          out.push({
            block,
            line: {
              bbox: cur.bbox,
              x: cur.x,
              y: cur.y,
              text: cur.text,
              fontName: name,
              size: Math.round(cur.size * 100) / 100,
              color: cur.color,
              bold: m.bold,
              italic: m.italic,
            },
          });
        }
        cur = null;
      },
    });
    return out;
  }

  getTextBlocks(pageIndex: number): TextBlock[] {
    const groups = new Map<number, TextLine[]>();
    for (const { block, line } of this.collectLines(pageIndex)) {
      if (!groups.has(block)) groups.set(block, []);
      groups.get(block)!.push(line);
    }
    return [...groups.entries()].map(([b, lines]) => ({
      id: `${pageIndex}:${b}`,
      lines,
      bbox: [
        Math.min(...lines.map((l) => l.bbox[0])),
        Math.min(...lines.map((l) => l.bbox[1])),
        Math.max(...lines.map((l) => l.bbox[2])),
        Math.max(...lines.map((l) => l.bbox[3])),
      ] as Rect,
    }));
  }

  pageText(pageIndex: number): string {
    return this.page(pageIndex).toStructuredText("").asText();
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
      this.page(p).toStructuredText("").walk({
        beginLine: () => (chars = []),
        onChar: (c, _o, _f, _s, quad) => {
          const xs = [quad[0], quad[2], quad[4], quad[6]];
          const ys = [quad[1], quad[3], quad[5], quad[7]];
          chars.push({ c, r: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] });
        },
        endLine: flush,
      });
      if (rects.length) hits.push({ page: p, rects });
    }
    return hits;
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

  /** Sayfadaki orijinal fontu (tam gömülü, subset değil) bulur; tüm karakterleri içeriyorsa döndürür. */
  /**
   * Orijinal fontu yalnızca güvenle kullanılabiliyorsa döndürür. Font programı subset olabilir (ad
   * öneki olmasa bile), bu yüzden yeni metindeki her karakter bu fontla bu sayfada zaten yazılmış olmalı.
   */
  private findOriginalFont(pageIndex: number, name: string, text: string): mupdf.Font | null {
    let found: mupdf.Font | null = null;
    const used = new Set<string>();
    this.page(pageIndex).toStructuredText("preserve-spans").walk({
      onChar: (c, _o, font) => {
        if (font.getName() !== name) return;
        if (!found) found = font;
        used.add(c);
      },
    });
    const f = found as mupdf.Font | null;
    if (!f) return null;
    for (const ch of text) if (/\S/.test(ch) && !used.has(ch)) return null;
    return f;
  }

  private measure(font: mupdf.Font, text: string, size: number): number {
    let w = 0;
    for (const ch of text) w += font.advanceGlyph(font.encodeCharacter(ch.codePointAt(0)!)) * size;
    return w;
  }

  private wrap(font: mupdf.Font, text: string, size: number, maxW: number): { text: string; last: boolean }[] {
    const out: { text: string; last: boolean }[] = [];
    for (const para of text.split("\n")) {
      const start = out.length;
      let cur = "";
      for (const word of para.split(/( )/)) {
        const t = cur + word;
        if (cur && this.measure(font, t.trimEnd(), size) > maxW) {
          out.push({ text: cur.trimEnd(), last: false });
          cur = word.trimStart();
        } else cur = t;
      }
      out.push({ text: cur.trimEnd(), last: true });
      void start;
    }
    return out;
  }

  private async writeText(pageIndex: number, x: number, baseline: number, width: number, text: string, st: TextStyle, orig?: mupdf.Font | null): Promise<EditResult> {
    const doc = this.d();
    const page = this.page(pageIndex);
    let font: mupdf.Font;
    let ref: mupdf.PDFObject;
    if (orig) {
      font = orig;
      ref = doc.addFont(orig);
    } else ({ font, ref } = await this.getFont(st.fontKey, st.bold, st.italic));
    const lines = this.wrap(font, text, st.size, width);
    const step = st.size * st.lineHeight;
    const inv = mupdf.Matrix.invert(page.getTransform());

    const fname = `FSd${doc.countObjects()}`;
    const pageObj = page.getObject();
    let res = pageObj.get("Resources");
    if (res.isNull()) {
      res = doc.newDictionary();
      pageObj.put("Resources", res);
    }
    let fonts = res.get("Font");
    if (fonts.isNull()) {
      fonts = doc.newDictionary();
      res.put("Font", fonts);
    }
    fonts.put(fname, ref);

    const [r, g, b] = st.color;
    let ops = `q ${r} ${g} ${b} rg\n`;
    const hexOf = (str: string) => [...str].map((ch) => font.encodeCharacter(ch.codePointAt(0)!).toString(16).padStart(4, "0")).join("");
    const tm = (px: number, py: number) => mupdf.Matrix.concat([1, 0, 0, -1, px, py], inv).map((n) => +n.toFixed(4)).join(" ");
    lines.forEach((l, i) => {
      const ln = l.text;
      if (!ln) return;
      const py = baseline + i * step;
      const w = this.measure(font, ln, st.size);
      const justify = st.align === "justify" && !l.last && ln.includes(" ");
      const dx = st.align === "center" ? (width - w) / 2 : st.align === "right" ? width - w : 0;
      if (justify) {
        const words = ln.split(" ");
        const gap = (width - words.reduce((n, wd) => n + this.measure(font, wd, st.size), 0)) / (words.length - 1);
        let cx = x;
        for (const wd of words) {
          if (wd) ops += `BT /${fname} ${st.size} Tf ${tm(cx, py)} Tm <${hexOf(wd)}> Tj ET\n`;
          cx += this.measure(font, wd, st.size) + gap;
        }
      } else {
        ops += `BT /${fname} ${st.size} Tf ${tm(x + dx, py)} Tm <${hexOf(ln)}> Tj ET\n`;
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
    const stream = doc.addStream(ops, {});
    const contents = pageObj.get("Contents");
    if (contents.isArray()) contents.push(stream);
    else {
      const arr = doc.newArray();
      if (!contents.isNull()) arr.push(contents);
      arr.push(stream);
      pageObj.put("Contents", arr);
    }
    const bottom = baseline + (lines.length - 1) * step + st.size * 0.3;
    return { overflow: false, bottom };
  }

  private removeText(pageIndex: number, rects: Rect[]): void {
    const page = this.page(pageIndex);
    for (const r of rects) {
      const a = page.createAnnotation("Redact");
      a.setRect(r); // stext ile aynı uzay (y aşağı)
    }
    page.applyRedactions(false, mupdf.PDFPage.REDACT_IMAGE_NONE, mupdf.PDFPage.REDACT_LINE_ART_NONE, mupdf.PDFPage.REDACT_TEXT_REMOVE);
  }

  /** Bir bloğun metnini değiştirir: eski metni siler (görsel/çizgi kalır), yenisini yazar. */
  async editBlock(pageIndex: number, block: TextBlock, newText: string, style: TextStyle): Promise<EditResult> {
    this.beforeMutation();
    try {
      let orig: mupdf.Font | null = null;
      if (style.originalFont) orig = this.findOriginalFont(pageIndex, style.originalFont, newText);
      this.removeText(pageIndex, block.lines.map((l) => l.bbox));
      const first = block.lines[0];
      let width = block.bbox[2] - block.bbox[0];
      if (block.lines.length === 1) {
        // Tek satırlık blok: sayfa sağ kenar boşluğuna kadar genişleyebilir (gereksiz kaydırmayı önler).
        const [x0, , x1] = this.page(pageIndex).getBounds();
        width = Math.max(width, x1 - x0 - 36 - first.x);
      }
      const res = await this.writeText(pageIndex, first.x, first.y, width, newText, style, orig);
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
  styleOf(line: TextLine): TextStyle & { substituted: boolean } {
    const m = matchFont(line.fontName, line.bold, line.italic);
    return { originalFont: line.fontName, fontKey: m.key, size: line.size, color: line.color, bold: m.bold, italic: m.italic, align: "left" as Align, lineHeight: 1.2, substituted: m.substituted };
  }
}
