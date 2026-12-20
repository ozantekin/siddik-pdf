import { engine } from "../../engine-instance";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";
import { dataUrlToBytes } from "./storage";

const set = useStore.getState().set;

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
    set({ mode: "edit-text", pendingSignature: null, notice: null, version: useStore.getState().version + 1, selection: { kind: "image", page, index: o.index, bbox: o.bbox } });
    await refreshHistory();
  } catch (e) {
    console.error(e);
    set({ mode: "view", pendingSignature: null, notice: { kind: "error", text: "İmza yerleştirilemedi. Başka bir imza deneyin." } });
  }
}
