/** Saf (tarayıcı API'si gerektirmeyen) görüntü işlemleri: imza temizleme, kırpma, eğiklik. */
export interface Rgba {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export const DEFAULT_THRESHOLD = 235;

/** Açık (beyaz/gri) pikselleri saydam yapar. `threshold` üstü tam saydam; altına doğru 65 birimlik yumuşak geçiş. */
export function whiteToAlpha(src: Rgba, threshold = DEFAULT_THRESHOLD): Rgba {
  const data = new Uint8ClampedArray(src.data);
  const soft = 65;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const k = Math.min(1, Math.max(0, (threshold - lum) / soft));
    data[i + 3] = Math.round(data[i + 3] * k);
  }
  return { data, width: src.width, height: src.height };
}

/** Görünür (alfa > eşik) pikselleri çevreleyen kutu [x0,y0,x1,y1] (dahil). Boşsa null. */
export function inkBox(img: Rgba, minAlpha = 8): [number, number, number, number] | null {
  const { data, width, height } = img;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (data[(y * width + x) * 4 + 3] > minAlpha) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 < 0 ? null : [x0, y0, x1, y1];
}

export function cropRgba(img: Rgba, box: [number, number, number, number], pad = 4): Rgba {
  const x0 = Math.max(0, box[0] - pad), y0 = Math.max(0, box[1] - pad);
  const x1 = Math.min(img.width - 1, box[2] + pad), y1 = Math.min(img.height - 1, box[3] + pad);
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) data.set(img.data.subarray(((y0 + y) * img.width + x0) * 4, ((y0 + y) * img.width + x0 + w) * 4), y * w * 4);
  return { data, width: w, height: h };
}

/** Görüntüyü merkezi etrafında `deg` derece (saat yönü +) döndürür; tuval büyür, boşluk saydamdır. Çift doğrusal örnekleme. */
export function rotateRgba(img: Rgba, deg: number): Rgba {
  if (!deg) return img;
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const w = Math.ceil(Math.abs(img.width * c) + Math.abs(img.height * s));
  const h = Math.ceil(Math.abs(img.width * s) + Math.abs(img.height * c));
  const out = new Uint8ClampedArray(w * h * 4);
  const cx = img.width / 2, cy = img.height / 2, ox = w / 2, oy = h / 2;
  const px = (x: number, y: number, k: number) => (x < 0 || y < 0 || x >= img.width || y >= img.height ? 0 : img.data[(y * img.width + x) * 4 + k]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      // çıktı → kaynak (ters döndürme)
      const dx = x - ox, dy = y - oy;
      const sx = dx * c + dy * s + cx, sy = -dx * s + dy * c + cy;
      const fx = Math.floor(sx), fy = Math.floor(sy), tx = sx - fx, ty = sy - fy;
      if (fx < -1 || fy < -1 || fx >= img.width || fy >= img.height) continue;
      const o = (y * w + x) * 4;
      let a = 0;
      const ch = [0, 0, 0];
      for (const [ix, iy, wt] of [[fx, fy, (1 - tx) * (1 - ty)], [fx + 1, fy, tx * (1 - ty)], [fx, fy + 1, (1 - tx) * ty], [fx + 1, fy + 1, tx * ty]] as const) {
        const al = px(ix, iy, 3) * wt;
        a += al;
        for (let k = 0; k < 3; k++) ch[k] += px(ix, iy, k) * al;
      }
      if (a > 0) for (let k = 0; k < 3; k++) out[o + k] = Math.round(ch[k] / a);
      out[o + 3] = Math.round(a);
    }
  return { data: out, width: w, height: h };
}

/** Mürekkep satır yoğunluğu en keskin olan açıyı (derece, −15…15) bulur; taranmış imzanın yatayını düzeltmek için. */
export function estimateSkew(img: Rgba): number {
  const pts: [number, number][] = [];
  const step = Math.max(1, Math.round(Math.max(img.width, img.height) / 220));
  for (let y = 0; y < img.height; y += step)
    for (let x = 0; x < img.width; x += step) if (img.data[(y * img.width + x) * 4 + 3] > 64) pts.push([x, y]);
  if (pts.length < 20) return 0;
  let best = 0, bestScore = -1;
  for (let a = -15; a <= 15; a += 0.5) {
    const r = (a * Math.PI) / 180, s = Math.sin(r), c = Math.cos(r);
    const hist = new Map<number, number>();
    for (const [x, y] of pts) {
      const k = Math.round((y * c - x * s) / step);
      hist.set(k, (hist.get(k) ?? 0) + 1);
    }
    let score = 0;
    for (const v of hist.values()) score += v * v;
    if (score > bestScore) { bestScore = score; best = a; }
  }
  return best;
}
