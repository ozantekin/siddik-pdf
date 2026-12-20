import { engine } from "../../engine-instance";
import { t } from "../../i18n";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";

const set = useStore.getState().set;

export async function addMarkup(page: number, p: [number, number], q: [number, number]): Promise<void> {
  const { markupType, markupColor } = useStore.getState();
  try {
    const n = await engine.addMarkup(page, markupType, p, q, markupColor);
    if (!n) return void set({ notice: { kind: "info", text: t("noTextHere") } });
    set({ version: useStore.getState().version + 1, notice: null });
    await refreshHistory();
  } catch (e) {
    console.error(e);
    set({ notice: { kind: "error", text: t("errGeneric") } });
  }
}

export async function deleteMarkup(): Promise<void> {
  const sel = useStore.getState().selection;
  if (sel?.kind !== "markup") return;
  await engine.deleteMarkup(sel.page, sel.index);
  set({ selection: null, version: useStore.getState().version + 1 });
  await refreshHistory();
}
