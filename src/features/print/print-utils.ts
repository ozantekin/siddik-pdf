import { parseRange } from "../pages/range";

export const PRINT_DPI = 300;
/** Tek sayfanın en çok piksel sayısı (A0 gibi dev sayfalarda bellek taşmasın). */
export const MAX_PAGE_PIXELS = 40_000_000;

/** 300 DPI hedefli çizim ölçeği; sayfa çok büyükse piksel sınırına göre düşürülür. */
export function printScale(wPt: number, hPt: number, dpi = PRINT_DPI, maxPixels = MAX_PAGE_PIXELS): number {
  const want = dpi / 72;
  const cap = Math.sqrt(maxPixels / (wPt * hPt));
  return Math.min(want, cap);
}

export type PrintRange = { kind: "all" } | { kind: "current" } | { kind: "custom"; text: string };

/** Aralık seçiminden 0 tabanlı sayfa listesi; geçersizse null. */
export function pagesFor(r: PrintRange, total: number, current: number): number[] | null {
  if (r.kind === "all") return Array.from({ length: total }, (_, i) => i);
  if (r.kind === "current") return [current];
  return parseRange(r.text, total);
}

/** @page boyutu ve yerleşim CSS'i. fit=true: her sayfa kâğıda sığar; false: gerçek boyut (1 pt = 1 pt). */
export function printCss(first: { width: number; height: number }, fit: boolean): string {
  const img = fit
    ? "width:100vw;height:100vh;object-fit:contain;"
    : "width:var(--w);height:var(--h);";
  return `@page{size:${first.width}pt ${first.height}pt;margin:0}@media print{html,body,#root{margin:0!important;height:auto!important;background:#fff!important}.app{display:none!important}#print-root{display:block!important}#print-root img{display:block;${img}break-after:page;page-break-after:always}}`;
}

