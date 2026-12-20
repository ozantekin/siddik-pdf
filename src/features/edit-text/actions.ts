import { engine } from "../../engine-instance";
import { t } from "../../i18n";
import { fontLabel } from "../../pdf-engine/font-matcher";
import type { TextBlock, TextStyle } from "../../pdf-engine/text-model";
import { useStore } from "../../store";

const set = useStore.getState().set;

export async function refreshHistory(): Promise<void> {
  const [canUndo, canRedo, dirty] = await Promise.all([engine.canUndo(), engine.canRedo(), engine.isDirty()]);
  set({ canUndo, canRedo, dirty });
}

export async function startEdit(page: number, block: TextBlock | null, at?: { x: number; y: number }): Promise<void> {
  if (useStore.getState().editing) await commitEdit();
  if (block?.locked) {
    set({ notice: { kind: "warn", text: block.locked }, selection: null });
    return;
  }
  if (block) {
    const info = await engine.styleOfBlock(block);
    const { substituted: _s, ...style } = info;
    set({
      styleTouched: false,
      editing: { page, block, text: block.lines.map((l) => l.text).join("\n"), style, originalFont: block.lines[0].fontName.replace(/^[A-Z]{6}\+/, "") },
      notice: null,
    });
  } else {
    const style: TextStyle = { fontKey: "sans", size: 12, color: [0, 0, 0], bold: false, italic: false, align: "left", lineHeight: 1.2 };
    set({ editing: { page, block: null, at, text: "", style }, notice: null });
  }
}

export function cancelEdit(): void {
  set({ editing: null });
}

export async function commitEdit(): Promise<void> {
  const ed = useStore.getState().editing;
  if (!ed) return;
  set({ editing: null, styleTouched: false });
  try {
    if (ed.block) {
      const unchanged = ed.text === ed.block.lines.map((l) => l.text).join("\n") && !useStore.getState().styleTouched;
      if (unchanged) return;
      const r = await engine.editBlock(ed.page, ed.block, ed.text, ed.style);
      if (r.overflow) set({ notice: { kind: "warn", text: t("overflow") } });
      else if (r.fontFallback) set({ notice: { kind: "info", text: t("fontChanged", { from: ed.originalFont ?? "", to: fontLabel(ed.style.fontKey) }) } });
    } else if (ed.text.trim() && ed.at) {
      const w = Math.min(320, useStore.getState().sizes[ed.page].width - ed.at.x - 24);
      const r = await engine.addTextBox(ed.page, ed.at.x, ed.at.y + ed.style.size, w, ed.text, ed.style);
      if (r.overflow) set({ notice: { kind: "warn", text: t("overflow") } });
    } else return;
    set({ version: useStore.getState().version + 1 });
    await refreshHistory();
  } catch (e) {
    console.error(e);
    set({ notice: { kind: "error", text: t("errGeneric") } });
  }
}
