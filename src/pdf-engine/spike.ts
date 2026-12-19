// Faz 0 spike: redaction ile satırı sil, Türkçe metni gömülü fontla yaz.
import * as mupdf from "mupdf";

export interface StextLine {
  bbox: { x: number; y: number; w: number; h: number };
  font: { name: string; size: number };
  x: number;
  y: number; // taban çizgisi (y aşağı doğru)
  text: string;
}

export function openPdf(data: Uint8Array): mupdf.PDFDocument {
  return mupdf.Document.openDocument(data, "application/pdf") as mupdf.PDFDocument;
}

export function pageLines(doc: mupdf.PDFDocument, pageIndex: number): StextLine[] {
  const page = doc.loadPage(pageIndex);
  const json = JSON.parse(page.toStructuredText("preserve-spans").asJSON()) as {
    blocks: { type: string; lines?: StextLine[] }[];
  };
  return json.blocks.flatMap((b) => (b.type === "text" ? (b.lines ?? []) : []));
}

/** Tüm sayfa metni (kaydet→yeniden aç doğrulaması için). */
export function pageText(doc: mupdf.PDFDocument, pageIndex: number): string {
  return doc.loadPage(pageIndex).toStructuredText("").asText();
}

export interface ReplaceOptions {
  pageIndex: number;
  line: StextLine;
  newText: string;
  fontData: Uint8Array; // TTF
  fontSize?: number;
}

export function replaceLine(doc: mupdf.PDFDocument, o: ReplaceOptions): void {
  const page = doc.loadPage(o.pageIndex) as mupdf.PDFPage;
  const [, , , pageH] = page.getBounds();
  const b = o.line.bbox;

  // 1) Sadece metni sil: görsel/çizgiler korunur, kutu çizilmez.
  const annot = page.createAnnotation("Redact");
  // Not: annotasyon rect'i stext ile aynı uzayda (y aşağı, sayfa uzayı) — dönüştürme gerekmez.
  annot.setRect([b.x, b.y, b.x + b.w, b.y + b.h]);
  page.applyRedactions(
    false,
    mupdf.PDFPage.REDACT_IMAGE_NONE,
    mupdf.PDFPage.REDACT_LINE_ART_NONE,
    mupdf.PDFPage.REDACT_TEXT_REMOVE,
  );

  // 2) Yeni metni gömülü fontla yaz (Identity-H, subset).
  const font = new mupdf.Font("Yedek", o.fontData);
  const fontRef = doc.addFont(font);
  const size = o.fontSize ?? o.line.font.size;
  const hex = [...o.newText]
    .map((ch) => font.encodeCharacter(ch.codePointAt(0)!).toString(16).padStart(4, "0"))
    .join("");
  const fname = `FSp${doc.countObjects()}`;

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
  fonts.put(fname, fontRef);

  const ops = `q BT /${fname} ${size} Tf 0 g ${o.line.x} ${pageH - o.line.y} Td <${hex}> Tj ET Q`;
  const stream = doc.addStream(ops, {});
  const contents = pageObj.get("Contents");
  if (contents.isArray()) {
    contents.push(stream);
  } else {
    const arr = doc.newArray();
    arr.push(contents);
    arr.push(stream);
    pageObj.put("Contents", arr);
  }
}

export function save(doc: mupdf.PDFDocument): Uint8Array {
  return doc.saveToBuffer("garbage=2,compress").asUint8Array();
}
