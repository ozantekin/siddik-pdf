import { engine } from "../../engine-instance";
import { t } from "../../i18n";
import { fontLabel } from "../../pdf-engine/font-matcher";
import type { TextBlock, TextStyle } from "../../pdf-engine/text-model";
import { useStore } from "../../store";

const set = useStore.getState().set;

const norm = (x: string) => x.replace(/^[A-Z]{6}\+/, "").replace(/[^a-z]/gi, "").toLowerCase();
const sameFont = (orig: string, key: Parameters<typeof fontLabel>[0]) => norm(orig).startsWith(norm(fontLabel(key)));

export async function refreshHistory(): Promise<void> {
  const [canUndo, canRedo, dirty] = await Promise.all([engine.canUndo(), engine.canRedo(), engine.isDirty()]);
  set({ canUndo, canRedo, dirty });
}

export async function startEdit(page: number, block: TextBlock | null, at?: { x: number; y: number }): Promise<void> {
  if (useStore.getState().editing) await commitEdit();
  if (block) {
    const info = await engine.styleOf(block.lines[0]);
    const { substituted: _s, ...style } = info;
    set({
      styleTouched: false,
      editing: { page, block, text: block.lines.map((l) => l.text).join("\n"), style, originalFont: block.lines[0].fontName.replace(/^[A-Z]{6}\+/, "") },
      notice: sameFont(block.lines[0].fontName, style.fontKey) ? null : { kind: "info", text: t("fontChanged", { from: block.lines[0].fontName.replace(/^[A-Z]{6}\+/, ""), to: fontLabel(style.fontKey) }) },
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
