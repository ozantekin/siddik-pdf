import { engine } from "../../engine-instance";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";
import { dataUrlToBytes } from "./storage";

const set = useStore.getState().set;

const pad = (n: number) => String(n).padStart(2, "0");
/** GG.AA.YYYY */
export function formatDate(d = new Date()): string {
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** İmzanın altına (sığmazsa üstüne) tarih yazar. */
async function addDateText(page: number, x: number, y: number, w: number, h: number, pageH: number): Promise<void> {
  const size = 9;
  const below = y + h + 4 + size * 1.3 <= pageH;
  const top = below ? y + h + 4 : y - 4 - size * 1.3;
  await engine.addTextBox(page, x, top + size, Math.max(w, 60), formatDate(), { fontKey: "sans", size, color: [0.04, 0.12, 0.55], bold: false, italic: false, align: "left", lineHeight: 1.2 });
}

/** Parafı tüm sayfalara (sağ alt köşe) koyar. */
export async function stampInitialsAll(dataUrl: string, skipFirst: boolean): Promise<number> {
  const n = await engine.stampInitials(dataUrlToBytes(dataUrl), { skipFirst, width: 48, margin: 24 });
  set({ version: useStore.getState().version + 1, signatureDialog: false, notice: { kind: "info", text: `Paraf ${n} sayfaya eklendi.` } });
  await refreshHistory();
  return n;
}

/** Bekleyen imzayı sayfada (x,y) noktasına ortalayarak yerleştirir ve görsel olarak seçer. */
export async function placeSignature(page: number, x: number, y: number): Promise<void> {
  const sig = useStore.getState().pendingSignature;
  if (!sig) return;
  const sz = useStore.getState().sizes[page];
  const w = Math.min(160, sz.width / 3);
  const h = (w * sig.h) / sig.w;
  try {
    const px = Math.max(0, Math.min(sz.width - w, x - w / 2));
    const py = Math.max(0, Math.min(sz.height - h, y - h / 2));
    const o = await engine.addImage(page, dataUrlToBytes(sig.dataUrl), px, py, w);
    if (useStore.getState().signDate) await addDateText(page, px, py, w, h, sz.height);
    set({ mode: "edit-text", pendingSignature: null, notice: null, version: useStore.getState().version + 1, selection: { kind: "image", page, index: o.index, bbox: o.bbox } });
    await refreshHistory();
  } catch (e) {
    console.error(e);
    set({ mode: "view", pendingSignature: null, notice: { kind: "error", text: "İmza yerleştirilemedi. Başka bir imza deneyin." } });
  }
}
