import { engine } from "../../engine-instance";
import { t } from "../../i18n";
import { getSettings } from "../../settings";
import { useStore } from "../../store";
import type { RGB, Rect, ShapeKind } from "../../pdf-engine/text-model";
import { refreshHistory } from "../edit-text/actions";

const set = useStore.getState().set;

async function done(): Promise<void> {
  set({ version: useStore.getState().version + 1, notice: null });
  await refreshHistory();
}
const fail = (e: unknown) => {
  console.error(e);
  set({ notice: { kind: "error", text: t("errGeneric") } });
};
/** Yazar adı her yeni işaretlemeden önce motora bildirilir (Worker yeniden başlasa da kaybolmaz). */
const author = () => engine.setAuthor(getSettings().authorName);

export async function addMarkup(page: number, p: [number, number], q: [number, number]): Promise<void> {
  const { markupType, markupColor } = useStore.getState();
  try {
    await author();
    const n = await engine.addMarkup(page, markupType, p, q, markupColor);
    if (!n) return void set({ notice: { kind: "info", text: t("noTextHere") } });
    await done();
  } catch (e) {
    fail(e);
  }
}

export async function addShape(page: number, kind: ShapeKind, p: [number, number], q: [number, number]): Promise<void> {
  const { markupColor, shapeFill, shapeWidth } = useStore.getState();
  try {
    await author();
    const fill: RGB | null = shapeFill && (kind === "Square" || kind === "Circle") ? (markupColor.map((v) => 1 - (1 - v) * 0.25) as RGB) : null;
    const idx = await engine.addShape(page, kind, p, q, markupColor, fill, shapeWidth);
    await done();
    set({ selection: { kind: "markup", page, index: idx } });
  } catch (e) {
    fail(e);
  }
}

export async function addFreeText(page: number, rect: Rect, text: string): Promise<void> {
  if (!text.trim()) return;
  const { markupColor } = useStore.getState();
  try {
    await author();
    const idx = await engine.addFreeText(page, rect, text, 12, markupColor.every((v) => v > 0.8) ? [0, 0, 0] : markupColor);
    await done();
    set({ selection: { kind: "markup", page, index: idx } });
  } catch (e) {
    fail(e);
  }
}

export async function deleteMarkup(): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "markup") return;
  await engine.deleteComment(sel.page, sel.index);
  set({ selection: null });
  await done();
}

export async function deleteComment(page: number, index: number): Promise<void> {
  await engine.deleteComment(page, index);
  const sel = useStore.getState().selection;
  if (sel?.kind === "markup" && sel.page === page) set({ selection: null });
  await done();
}

export async function moveComment(page: number, index: number, dx: number, dy: number): Promise<void> {
  try {
    if (await engine.moveComment(page, index, dx, dy)) await done();
  } catch (e) {
    fail(e);
  }
}

export async function recolorSelected(color: RGB): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "markup") return;
  await engine.recolorComment(sel.page, sel.index, color);
  await done();
}

export async function setCommentText(page: number, index: number, text: string): Promise<void> {
  await engine.setCommentText(page, index, text);
  await done();
}

/** İşaretlemeleri sayfaya işler. Geri alınabilir. */
export async function flattenAll(): Promise<void> {
  try {
    await engine.flattenAnnotations();
    set({ selection: null });
    await done();
    set({ notice: { kind: "info", text: "İşaretlemeler sayfaya işlendi; artık düzenlenemez. Geri alabilirsiniz." } });
  } catch (e) {
    fail(e);
  }
}

/** Taranmış sayfada seçilen bölgeyi örtüp yerine yeni metin yazar (7b). */
export async function replaceScanned(page: number, rect: Rect, text: string): Promise<void> {
  if (!text.trim()) return;
  try {
    const r = await engine.replaceScannedText(page, rect, text);
    await done();
    if (r.overflow) set({ notice: { kind: "info", text: "Yeni metin seçtiğiniz alandan uzun; alan aşağı doğru büyüdü. Gerekirse geri alıp daha geniş seçin." } });
  } catch (e) {
    fail(e);
  }
}
