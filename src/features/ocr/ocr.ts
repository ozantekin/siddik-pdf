import { createWorker, type Worker } from "tesseract.js";
import { unrotatePoint } from "../../pdf-engine/ocr-prep";
import type { OcrPage, OcrPrepOptions, OcrPrepResult, OcrWord } from "../../pdf-engine/text-model";

export interface OcrPaths {
  workerPath?: string;
  corePath?: string;
  langPath: string;
}
/** Tarayıcı/Tauri: dosyalar uygulamayla birlikte public/ocr altında gelir (çevrimdışı). */
export const defaultPaths = (): OcrPaths => {
  const base = import.meta.env?.BASE_URL ?? "/";
  return { workerPath: `${base}ocr/worker.min.js`, corePath: `${base}ocr/core`, langPath: `${base}ocr/lang` };
};

/** OCR için sayfa çizim ölçeği: ~300 dpi (PDF 72 pt/inç). */
export const OCR_SCALE = 300 / 72;
export const MIN_CONFIDENCE = 30;

export interface OcrSource {
  renderPage(index: number, scale: number): Promise<Uint8Array> | Uint8Array;
  /** Gri ton + eğiklik/temizlik ön işlemi (yoksa düz çizim kullanılır). */
  renderForOcr?(index: number, scale: number, o: OcrPrepOptions): Promise<OcrPrepResult> | OcrPrepResult;
}

export const DEFAULT_PREP: OcrPrepOptions = { deskew: true, clean: true };

export interface OcrProgress {
  page: number; // şu an işlenen (0 tabanlı, listedeki sıra değil sayfa no)
  done: number; // biten sayfa sayısı
  total: number;
}

/** Seçili sayfalarda metin tanır; sonucu sayfa uzayında (pt) kelime kutuları olarak döndürür. */
export async function runOcr(
  src: OcrSource,
  pages: number[],
  paths: OcrPaths,
  onProgress?: (p: OcrProgress) => void,
  signal?: { cancelled: boolean },
  prep: OcrPrepOptions | null = DEFAULT_PREP,
): Promise<OcrPage[]> {
  let worker: Worker | null = null;
  const out: OcrPage[] = [];
  try {
    worker = await createWorker("tur", 1, { ...paths, cacheMethod: "none", gzip: true });
    let done = 0;
    for (const p of pages) {
      if (signal?.cancelled) break;
      onProgress?.({ page: p, done, total: pages.length });
      let img: Uint8Array, rot = 0, iw = 0, ih = 0;
      if (prep && src.renderForOcr) {
        const r = await src.renderForOcr(p, OCR_SCALE, prep);
        img = r.png; rot = r.deskewDeg; iw = r.width; ih = r.height;
      } else img = await src.renderPage(p, OCR_SCALE);
      const res = await worker.recognize(img as unknown as Buffer, {}, { blocks: true });
      const words: OcrWord[] = [];
      for (const b of res.data.blocks ?? [])
        for (const para of b.paragraphs)
          for (const line of para.lines)
            for (const w of line.words) {
              if (w.confidence < MIN_CONFIDENCE || !w.text.trim()) continue;
              // Döndürülmüş görüntüdeki kutu, özgün sayfa uzayına geri çevrilir (köşelerin sınır kutusu)
              const c = [[w.bbox.x0, w.bbox.y0], [w.bbox.x1, w.bbox.y0], [w.bbox.x0, w.bbox.y1], [w.bbox.x1, w.bbox.y1]].map(([x, y]) => unrotatePoint(x, y, iw, ih, rot));
              const xs = c.map((q) => q[0]), ys = c.map((q) => q[1]);
              words.push({ text: w.text, bbox: [Math.min(...xs) / OCR_SCALE, Math.min(...ys) / OCR_SCALE, Math.max(...xs) / OCR_SCALE, Math.max(...ys) / OCR_SCALE] });
            }
      out.push({ page: p, words });
      done++;
      onProgress?.({ page: p, done, total: pages.length });
    }
  } finally {
    await worker?.terminate();
  }
  return out;
}
