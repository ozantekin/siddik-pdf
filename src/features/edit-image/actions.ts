import { engine } from "../../engine-instance";
import { t } from "../../i18n";
import { getFs } from "../../platform/fs";
import type { ImageObj, Matrix6 } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";

const set = useStore.getState().set;
const bump = () => set({ version: useStore.getState().version + 1 });

function fail(e: unknown) {
  console.error(e);
  const msg = e instanceof Error && /okunamad/.test(e.message) ? t("errImage") : t("errGeneric");
  set({ notice: { kind: "error", text: msg } });
}

const select = (page: number, o: ImageObj | null) =>
  set({ selection: o ? { kind: "image", page, index: o.index, bbox: o.bbox } : null });

export async function addImageFromDialog(): Promise<void> {
  if (!useStore.getState().fileName) return;
  const f = await (await getFs()).openImageDialog();
  if (!f) return;
  await addImageData(f.data);
}

/** Pano veya sürükle-bırak ile gelen görseli geçerli sayfaya ekler. */
export async function addImageData(data: Uint8Array): Promise<void> {
  const { fileName, currentPage, sizes, readOnly } = useStore.getState();
  if (!fileName || readOnly) return;
  try {
    const sz = sizes[currentPage];
    const w = Math.min(220, sz.width / 2);
    const o = await engine.addImage(currentPage, data, (sz.width - w) / 2, sz.height / 4, w);
    set({ mode: "edit-text", editing: null });
    bump();
    select(currentPage, o);
    await refreshHistory();
  } catch (e) {
    fail(e);
  }
}

export async function transformSelected(m: Matrix6): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "image") return;
  try {
    const o = await engine.transformImage(sel.page, sel.index, m);
    bump();
    select(sel.page, o);
    await refreshHistory();
  } catch (e) {
    fail(e);
  }
}

export const nudgeSelected = (dx: number, dy: number) => transformSelected([1, 0, 0, 1, dx, dy]);

export function rotateSelected(dir: 1 | -1): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "image") return Promise.resolve();
  const [x0, y0, x1, y1] = sel.bbox;
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  return transformSelected(dir === 1 ? [0, 1, -1, 0, cx + cy, cy - cx] : [0, -1, 1, 0, cx - cy, cx + cy]);
}

/** Seçili görseli merkezi etrafında `deg` derece (saat yönü) döndürür. */
export function rotateSelectedBy(deg: number): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "image" || !Number.isFinite(deg) || deg === 0) return Promise.resolve();
  const [x0, y0, x1, y1] = sel.bbox;
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return transformSelected([c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy]);
}

export async function arrangeSelected(where: "front" | "back"): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "image") return;
  try {
    const o = await engine.arrangeImage(sel.page, sel.index, where);
    bump();
    select(sel.page, o);
    await refreshHistory();
  } catch (e) {
    fail(e);
  }
}

export async function deleteSelected(): Promise<void> {
  const sel = useStore.getState().selection;
  if (!sel || sel.kind === "markup") return;
  try {
    if (sel.kind === "image") await engine.deleteImage(sel.page, sel.index);
    else await engine.editBlock(sel.page, sel.block, "", await engine.styleOf(sel.block.lines[0]));
    set({ selection: null });
    bump();
    await refreshHistory();
  } catch (e) {
    fail(e);
  }
}

export async function replaceSelected(): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "image") return;
  const f = await (await getFs()).openImageDialog();
  if (!f) return;
  try {
    const o = await engine.replaceImage(sel.page, sel.index, f.data);
    bump();
    select(sel.page, o);
    await refreshHistory();
  } catch (e) {
    fail(e);
  }
}

export async function nudgeText(dx: number, dy: number): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "text") return;
  try {
    const st = await engine.styleOf(sel.block.lines[0]);
    const text = sel.block.lines.map((l) => l.text).join("\n");
    await engine.editBlock(sel.page, sel.block, text, st, { dx, dy });
    const b = sel.block;
    set({ selection: null });
    void b;
    bump();
    await refreshHistory();
  } catch (e) {
    fail(e);
  }
}
