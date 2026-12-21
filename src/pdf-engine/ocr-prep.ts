/** OCR ön işleme: gri ton görüntüde eğiklik düzeltme ve arka plan temizliği. Saf fonksiyonlar (tarayıcı/Node'da aynı). */
export interface Gray {
  data: Uint8Array;
  width: number;
  height: number;
}

/** Yerel ortalamaya göre ikilileştirir (eşit olmayan aydınlatma ve gölgelere dayanıklı). Siyah=0, beyaz=255. */
export function binarizeLocal(g: Gray, radius = 25, bias = 0.88): Gray {
  const { width: w, height: h } = g;
  const W = w + 1;
  const integral = new Uint32Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += g.data[y * w + x];
      integral[(y + 1) * W + x + 1] = integral[y * W + x + 1] + row;
    }
  }
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - radius), y1 = Math.min(h, y + radius + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - radius), x1 = Math.min(w, x + radius + 1);
      const sum = integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      out[y * w + x] = g.data[y * w + x] < mean * bias ? 0 : 255;
    }
  }
  return { data: out, width: w, height: h };
}

/** Metin satırlarının yatayla yaptığı açıyı (derece, −6…6) projeksiyon profiliyle bulur; güvenilmezse 0. */
export function estimateTextSkew(g: Gray): number {
  // Hızlı olsun diye ~4 kat küçültülmüş koyu noktalar
  const step = Math.max(2, Math.round(Math.max(g.width, g.height) / 700));
  const pts: [number, number][] = [];
  for (let y = 0; y < g.height; y += step)
    for (let x = 0; x < g.width; x += step) if (g.data[y * g.width + x] < 128) pts.push([x / step, y / step]);
  if (pts.length < 200) return 0;
  const score = (deg: number) => {
    const r = (deg * Math.PI) / 180, s = Math.sin(r), c = Math.cos(r);
    const hist = new Map<number, number>();
    for (const [x, y] of pts) {
      const k = Math.round(y * c - x * s);
      hist.set(k, (hist.get(k) ?? 0) + 1);
    }
    let sc = 0;
    for (const v of hist.values()) sc += v * v;
    return sc;
  };
  let best = 0, bestScore = -1;
  for (let a = -6; a <= 6.001; a += 0.25) {
    const sc = score(a);
    if (sc > bestScore) { bestScore = sc; best = a; }
  }
  const base = score(0);
  // Kayda değer iyileşme yoksa dokunma
  if (Math.abs(best) < 0.3 || bestScore < base * 1.03) return 0;
  return best;
}

/** İçeriği merkez etrafında `deg` derece (saat yönü +) döndürür; boyut aynı kalır, boşluk beyaz. */
export function rotateGray(g: Gray, deg: number): Gray {
  if (!deg) return g;
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const { width: w, height: h } = g;
  const out = new Uint8Array(w * h).fill(255);
  const cx = w / 2, cy = h / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x - cx, dy = y - cy;
      const sx = dx * c + dy * s + cx, sy = -dx * s + dy * c + cy;
      const fx = Math.floor(sx), fy = Math.floor(sy);
      if (fx < 0 || fy < 0 || fx >= w - 1 || fy >= h - 1) continue;
      const tx = sx - fx, ty = sy - fy;
      const i = fy * w + fx;
      out[y * w + x] = Math.round(g.data[i] * (1 - tx) * (1 - ty) + g.data[i + 1] * tx * (1 - ty) + g.data[i + w] * (1 - tx) * ty + g.data[i + w + 1] * tx * ty);
    }
  return { data: out, width: w, height: h };
}

/** İşlenmiş görüntüdeki (p') noktayı özgün görüntü uzayına geri çevirir. `deg`: rotateGray'e verilen açı. */
export function unrotatePoint(x: number, y: number, w: number, h: number, deg: number): [number, number] {
  if (!deg) return [x, y];
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const dx = x - w / 2, dy = y - h / 2;
  // rotateGray: kaynak = R^-1 · çıktı → çıktıdaki nokta, kaynak noktanın R ile döndürülmüşüdür; geri: R^-1
  return [dx * c + dy * s + w / 2, -dx * s + dy * c + h / 2];
}
