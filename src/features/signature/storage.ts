export interface SavedSignature {
  id: string;
  dataUrl: string; // saydam PNG
  w: number;
  h: number;
}
const KEY = "signatures";

export function loadSignatures(): SavedSignature[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as SavedSignature[];
  } catch {
    return [];
  }
}
export function saveSignature(s: Omit<SavedSignature, "id">): SavedSignature[] {
  const list = [{ ...s, id: String(Date.now()) }, ...loadSignatures()].slice(0, 6);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}
export function removeSignature(id: string): SavedSignature[] {
  const list = loadSignatures().filter((x) => x.id !== id);
  localStorage.setItem(KEY, JSON.stringify(list));
  return list;
}

export function dataUrlToBytes(url: string): Uint8Array {
  const bin = atob(url.split(",")[1]);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

/** Mürekkep olan bölgeye kırpar (kenar boşluğuyla). Boşsa null. */
export function cropToInk(c: HTMLCanvasElement, pad = 6): { dataUrl: string; w: number; h: number } | null {
  const ctx = c.getContext("2d")!;
  const { width, height } = c;
  const d = ctx.getImageData(0, 0, width, height).data;
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (d[(y * width + x) * 4 + 3] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad);
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1;
  out.height = y1 - y0 + 1;
  out.getContext("2d")!.drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return { dataUrl: out.toDataURL("image/png"), w: out.width, h: out.height };
}

/** Yüklenen görselde beyaza yakın arka planı saydam yapar (taranmış/fotoğraflanmış imza için). */
export async function imageToTransparentSignature(bytes: Uint8Array): Promise<{ dataUrl: string; w: number; h: number } | null> {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart]));
  const max = 800;
  const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * sc);
  c.height = Math.round(bmp.height * sc);
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const img = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const lum = 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
    const a = img.data[i + 3];
    // 235 üstü tam saydam, 170 altı tam opak; arası yumuşak geçiş
    const k = Math.min(1, Math.max(0, (235 - lum) / 65));
    img.data[i + 3] = Math.round(a * k);
  }
  ctx.putImageData(img, 0, 0);
  return cropToInk(c, 4);
}
