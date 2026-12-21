import { getFs } from "../../platform/fs";
import { cropRgba, inkBox, rotateRgba, whiteToAlpha, DEFAULT_THRESHOLD, type Rgba } from "./image-ops";

export type SigKind = "signature" | "initials";
export interface SavedSignature {
  id: string;
  kind: SigKind;
  dataUrl: string; // saydam PNG
  w: number;
  h: number;
}
export const MAX_SIGNATURES = 5;
const FILE = "signatures.json";
const OLD_KEY = "signatures"; // eski sürüm: localStorage

/** Listeye yeni öğe ekler: en çok 5 imza + 1 paraf. Paraf varsa değiştirilir. İmza sınırı aşılırsa `full` döner. */
export function addToList(list: SavedSignature[], s: Omit<SavedSignature, "id">): { list: SavedSignature[]; full: boolean } {
  const item: SavedSignature = { ...s, id: `${Date.now()}${Math.floor(Math.random() * 1000)}` };
  if (s.kind === "initials") return { list: [item, ...list.filter((x) => x.kind !== "initials")], full: false };
  if (list.filter((x) => x.kind === "signature").length >= MAX_SIGNATURES) return { list, full: true };
  return { list: [item, ...list], full: false };
}

let cache: SavedSignature[] | null = null;

const normalize = (raw: unknown): SavedSignature[] =>
  (Array.isArray(raw) ? raw : []).filter((x) => x && typeof x.dataUrl === "string").map((x) => ({ id: String(x.id), kind: x.kind === "initials" ? "initials" : "signature", dataUrl: x.dataUrl, w: +x.w, h: +x.h }) as SavedSignature);

export async function loadSignatures(): Promise<SavedSignature[]> {
  if (cache) return cache;
  const fs = await getFs();
  let list: SavedSignature[] = [];
  try {
    const txt = await fs.readPrivate(FILE);
    if (txt) list = normalize(JSON.parse(txt));
    else {
      // Eski sürümden taşı: localStorage → uygulama veri klasörü (bir kez)
      const old = localStorage.getItem(OLD_KEY);
      if (old) {
        list = normalize(JSON.parse(old)).slice(0, MAX_SIGNATURES);
        await fs.writePrivate(FILE, JSON.stringify(list));
        localStorage.removeItem(OLD_KEY);
      }
    }
  } catch {
    list = [];
  }
  cache = list;
  return list;
}

async function persist(list: SavedSignature[]): Promise<SavedSignature[]> {
  cache = list;
  await (await getFs()).writePrivate(FILE, JSON.stringify(list));
  return list;
}

export async function saveSignature(s: Omit<SavedSignature, "id">): Promise<{ list: SavedSignature[]; full: boolean }> {
  const r = addToList(await loadSignatures(), s);
  if (!r.full) await persist(r.list);
  return r;
}
export async function removeSignature(id: string): Promise<SavedSignature[]> {
  return persist((await loadSignatures()).filter((x) => x.id !== id));
}
/** Testler için. */
export function _resetSignatureCache(): void {
  cache = null;
}

export function dataUrlToBytes(url: string): Uint8Array {
  const bin = atob(url.split(",")[1]);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

// ---- Tuval ↔ saf görüntü köprüsü (yalnızca tarayıcıda) ----
export function canvasToRgba(c: HTMLCanvasElement): Rgba {
  const d = c.getContext("2d")!.getImageData(0, 0, c.width, c.height);
  return { data: d.data, width: d.width, height: d.height };
}
export function rgbaToDataUrl(img: Rgba): string {
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0);
  return c.toDataURL("image/png");
}
export function finish(img: Rgba, pad = 4): { dataUrl: string; w: number; h: number } | null {
  const box = inkBox(img);
  if (!box) return null;
  const out = cropRgba(img, box, pad);
  return { dataUrl: rgbaToDataUrl(out), w: out.width, h: out.height };
}

/** Mürekkep olan bölgeye kırpar (kenar boşluğuyla). Boşsa null. */
export function cropToInk(c: HTMLCanvasElement, pad = 6): { dataUrl: string; w: number; h: number } | null {
  return finish(canvasToRgba(c), pad);
}

/** Yüklenen görseli (en çok 800 px) ham piksellere çevirir. */
export async function decodeImage(bytes: Uint8Array): Promise<Rgba> {
  const bmp = await createImageBitmap(new Blob([bytes as BlobPart]));
  const sc = Math.min(1, 800 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * sc);
  c.height = Math.round(bmp.height * sc);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return canvasToRgba(c);
}

/** Görsel imza: eşik + eğiklik düzeltme + kırpma. */
export function processScan(src: Rgba, threshold: number, skewDeg: number): { dataUrl: string; w: number; h: number } | null {
  return finish(rotateRgba(whiteToAlpha(src, threshold), skewDeg), 4);
}
export { DEFAULT_THRESHOLD };
