import type { Align, Rect, TextBlock, TextLine } from "./text-model";

export interface BlockLayout { align: Align; lineHeight: number }

const median = (a: number[]): number => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

/**
 * Blokun satırlarından hizalama ve satır aralığını çıkarır; yeniden yazılırken görünüm korunsun.
 * Emin olunamazsa sola yaslı ve 1,2 (eski davranış).
 */
export function detectLayout(block: TextBlock): BlockLayout {
  const L = block.lines;
  const size = L[0].size || 12;
  let lineHeight = 1.2;
  if (L.length >= 2) {
    const steps: number[] = [];
    for (let i = 1; i < L.length; i++) { const d = L[i].y - L[i - 1].y; if (d > size * 0.5 && d < size * 3) steps.push(d); }
    if (steps.length) lineHeight = Math.min(2.5, Math.max(0.9, Math.round((median(steps) / size) * 100) / 100));
  }
  if (L.length < 2) return { align: "left", lineHeight };
  const tol = size * 0.25 + 0.5;
  const lefts = L.map((l) => l.bbox[0]), rights = L.map((l) => l.bbox[2]), mids = L.map((l) => (l.bbox[0] + l.bbox[2]) / 2);
  const near = (a: number[]) => Math.max(...a) - Math.min(...a) <= tol;
  let align: Align = "left";
  if (near(lefts)) {
    const body = rights.slice(0, -1);
    const last = rights[rights.length - 1];
    // Son satır hariç hepsi aynı sağ kenarda, son satır kısa → iki yana yaslı (en az 3 satır ve gözle ayırt edilir fark).
    if (L.length >= 3 && near(body) && last <= Math.max(...body) + tol) align = "justify";
  } else if (near(mids) && L.length >= 2) align = "center";
  else if (near(rights)) align = "right";
  return { align, lineHeight };
}

const unionBox = (a: Rect, b: Rect): Rect => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
/** Görünüm aynı mı? (Belge düzenleyicileri her parçaya ayrı yazı tipi alt kümesi verebilir; ad değil boyut/kalınlık/renk karşılaştırılır.) */
const sameStyle = (a: TextLine, b: TextLine) =>
  Math.abs(a.size - b.size) < 0.15 * a.size && a.bold === b.bold && a.italic === b.italic && a.color.every((v, i) => Math.abs(v - b.color[i]) < 0.05);
/** Bundan geniş yatay boşluk = ayrı sütun/hücre (boyutun katı). */
export const COLUMN_GAP = 1.0;

/**
 * Aynı taban çizgisindeki parçaları tek satırda birleştirir. İki yana yaslı metinde MuPDF her kelimeyi ayrı
 * "satır" olarak verir; birleştirilmezse yeniden yazarken düzen bozulur. Yazı tipi/boyutu farklı parçalar ayrı kalır.
 */
export function mergeFragments(lines: TextLine[]): TextLine[] {
  const out: TextLine[] = [];
  for (const l of lines) {
    const prev = out[out.length - 1];
    if (prev && sameStyle(prev, l) && Math.abs(prev.y - l.y) < 0.6 && l.bbox[0] >= prev.bbox[2] - 1 && l.bbox[0] - prev.bbox[2] <= prev.size * COLUMN_GAP) {
      const gap = l.bbox[0] - prev.bbox[2];
      prev.text = prev.text.replace(/\s+$/, "") + (gap > prev.size * 0.15 ? " " : "") + l.text.replace(/^\s+/, "");
      prev.bbox = unionBox(prev.bbox, l.bbox);
    } else out.push({ ...l, bbox: [...l.bbox] as Rect });
  }
  return out;
}

const boxOf = (lines: TextLine[]): Rect => lines.map((l) => l.bbox).reduce(unionBox);

/**
 * Yaslı bir paragrafın her görsel satırı ayrı blok olarak gelebilir. Art arda ≥3 tek satırlık blok aynı yazı tipinde,
 * aynı sol kenarda, eşit satır adımında ve (sonuncu hariç) aynı sağ kenardaysa tek paragraf yapılır.
 * Liste/tablo satırları bu ölçütleri tutturamaz (sağ kenarları farklıdır), bu yüzden komşuları etkilenmez.
 */
export function mergeParagraphs(blocks: TextBlock[]): TextBlock[] {
  const out: TextBlock[] = [];
  let i = 0;
  while (i < blocks.length) {
    const a = blocks[i];
    let end = i;
    if (a.lines.length === 1) {
      const l0 = a.lines[0];
      const tol = l0.size * 0.25 + 0.5;
      const single = (b: TextBlock | undefined) => b !== undefined && b.lines.length === 1;
      const wordy = (b: TextBlock) => /\S\s+\S/.test(b.lines[0].text); // tek kelimelik satırlar (kod/numara sütunu) paragraf sayılmaz
      if (!wordy(a)) { out.push(a); i++; continue; }
      let step = 0;
      let j = i + 1;
      while (single(blocks[j])) {
        const prev = blocks[j - 1].lines[0], cur = blocks[j].lines[0];
        const d = cur.y - prev.y;
        if (!sameStyle(l0, cur) || Math.abs(cur.bbox[0] - l0.bbox[0]) > tol || d < l0.size * 0.9 || d > l0.size * 2.2) break;
        if (step && Math.abs(d - step) > l0.size * 0.15) break;
        step = step || d;
        j++;
      }
      // blocks[i..j-1] aday; sağ kenar ölçütü: sonuncu hariç hepsi a'nınkine yakın
      let k = i;
      while (k + 1 < j && Math.abs(blocks[k].lines[0].bbox[2] - l0.bbox[2]) <= tol) k++;
      // blocks[i..k-1] sağ kenar eşit; blocks[k] ya hâlâ eşit (k+1==j) ya da kısa son satır olabilir
      const lastOk = k < j && blocks[k].lines[0].bbox[2] <= l0.bbox[2] + tol;
      end = lastOk ? k : k - 1;
      if (end - i + 1 < 3) end = i;
    }
    if (end > i) {
      const group = blocks.slice(i, end + 1);
      const lines = group.flatMap((b) => b.lines);
      out.push({ ...group[0], lines, bbox: boxOf(lines) });
    } else out.push(a);
    i = end + 1;
  }
  return out;
}

/**
 * MuPDF bir tablo satırının tüm hücrelerini tek blokta verebilir. Aynı taban çizgisindeki satırlar asla aynı
 * paragraf değildir; dikeyde bitişik (≤1,7 satır aralığı) ve yatayda örtüşen satırlar aynı bloğa bağlanır, gerisi ayrı blok olur.
 */
export function splitCells(block: TextBlock): TextBlock[] {
  const L = block.lines;
  if (L.length < 2) return [block];
  const parent = L.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < L.length; i++) {
    for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j];
      const dy = Math.abs(b.y - a.y), size = Math.max(a.size, b.size);
      const overlap = Math.min(a.bbox[2], b.bbox[2]) - Math.max(a.bbox[0], b.bbox[0]) > 0;
      if (dy > size * 0.5 && dy < size * 1.7 && overlap) parent[find(j)] = find(i);
    }
  }
  const groups = new Map<number, TextLine[]>();
  L.forEach((l, i) => { const r = find(i); if (!groups.has(r)) groups.set(r, []); groups.get(r)!.push(l); });
  if (groups.size === 1) return [block];
  return [...groups.values()].map((lines, k) => ({ ...block, id: k === 0 ? block.id : `${block.id}.${k}`, lines, bbox: boxOf(lines) }));
}

/**
 * Aynı görsel satıra düşen parçaları (geniş boşlukla ayrılmış sözcükler) tek satırda birleştirir; yoksa
 * düzenleyicide alt alta dizilir, satır sayısı ve hiza yanlış algılanır, yeniden yazınca metin taşar.
 */
export function joinRows(block: TextBlock): TextBlock {
  const rows: TextLine[][] = [];
  for (const l of block.lines) {
    const row = rows.find((r) => Math.abs(r[0].y - l.y) < Math.max(r[0].size, l.size) * 0.35);
    if (row) row.push(l);
    else rows.push([l]);
  }
  if (rows.length === block.lines.length) return block;
  const lines = rows.map((r) => {
    const sorted = [...r].sort((a, b) => a.x - b.x);
    const main = sorted.reduce((a, b) => (b.text.length > a.text.length ? b : a));
    return { ...main, x: sorted[0].x, y: sorted[0].y, text: sorted.map((l) => l.text.trim()).join(" "), bbox: boxOf(sorted) };
  });
  return { ...block, lines, bbox: boxOf(lines) };
}
