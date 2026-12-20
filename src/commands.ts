import { engine } from "./engine-instance";
import { t } from "./i18n";
import { useStore, type Mode } from "./store";
import { commitEdit } from "./features/edit-text/actions";
import { confirmDiscard, openDialog, openRecent, redo, saveFile, stepHit, undo } from "./file-ops";
import { loadRecent } from "./platform/fs";
import { isTauri } from "./platform/platform";
import { isDuplicate } from "./dedupe";
import type { CommandId } from "./shortcuts";

/** Klavye ve (macOS) yerel menüden gelen tüm komutların tek giriş noktası. */
export type MenuId = CommandId | "fitPage" | "sidebar" | "about" | "settings" | "checkUpdate" | "report" | "openLogs" | "mode:view" | "mode:edit-text" | "mode:pages" | `recent:${number}`;

export function fit(kind: "width" | "page"): void {
  const { sizes, currentPage, set } = useStore.getState();
  const el = document.getElementById("viewer");
  const s = sizes[currentPage];
  if (!el || !s) return;
  const w = (el.clientWidth - 32) / s.width;
  set({ zoom: kind === "width" ? w : Math.min(w, (el.clientHeight - 24) / s.height) });
}

export const zoomBy = (f: number): void => {
  const { zoom, set } = useStore.getState();
  set({ zoom: Math.min(5, Math.max(0.2, zoom * f)) });
};

export async function setMode(mode: Mode): Promise<void> {
  const { set } = useStore.getState();
  await commitEdit();
  set({ mode, notice: null, selection: null });
  if (mode !== "view") {
    const info = await engine.pageInfo(useStore.getState().currentPage);
    if (!info.hasText && mode === "edit-text") set({ notice: { kind: "warn", text: t("scanned") } });
  }
}

export async function runCommand(id: MenuId, src: "key" | "menu"): Promise<void> {
  if (isDuplicate(id, src)) return;
  const st = useStore.getState();
  const hasDoc = !!st.fileName;
  if (id.startsWith("recent:")) {
    const p = loadRecent()[Number(id.slice(7))];
    if (p && (await confirmDiscard())) await openRecent(p);
    return;
  }
  switch (id as Exclude<MenuId, `recent:${number}`>) {
    case "open": return openDialog();
    case "save": return hasDoc ? saveFile() : undefined;
    case "saveAs": return hasDoc ? saveFile(true) : undefined;
    case "print": return hasDoc ? st.set({ printDialog: true }) : undefined;
    case "undo": return undoOrNative(() => undo(), "undo");
    case "redo": return undoOrNative(() => redo(), "redo");
    case "find": return hasDoc ? st.set({ searchOpen: true }) : undefined;
    case "findNext": return hasDoc ? stepHit(1) : undefined;
    case "findPrev": return hasDoc ? stepHit(-1) : undefined;
    case "zoomIn": return zoomBy(1.2);
    case "zoomOut": return zoomBy(1 / 1.2);
    case "fitWidth": return fit("width");
    case "fitPage": return fit("page");
    case "sidebar": return st.set({ sidebar: !st.sidebar });
    case "mode:view": return hasDoc ? setMode("view") : undefined;
    case "mode:edit-text": return hasDoc ? setMode("edit-text") : undefined;
    case "mode:pages": return hasDoc ? setMode("pages") : undefined;
    case "closeDoc": {
      if (!isTauri()) return;
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      return getCurrentWindow().close(); // onCloseRequested koruması devreye girer
    }
    case "quit": {
      if (!isTauri()) return;
      const { invoke } = await import("@tauri-apps/api/core");
      return invoke("request_quit");
    }
    case "about": return st.set({ aboutDialog: true });
    case "settings": return st.set({ settingsDialog: true });
    case "checkUpdate": return void (await import("./updater")).checkNow(true);
    case "report": return st.set({ reportDialog: true });
    case "openLogs": {
      if (!isTauri()) return;
      const { invoke } = await import("@tauri-apps/api/core");
      return invoke("open_log_dir");
    }
    case "commit": return;
  }
}

/** Metin kutusu odaktayken ⌘Z/⇧⌘Z kutunun kendi geri almasını yapar; aksi halde belge geri alması. */
function undoOrNative(doc: () => Promise<void>, kind: "undo" | "redo"): Promise<void> | void {
  const el = document.activeElement as HTMLElement | null;
  if (el && (el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && (el as HTMLInputElement).type === "text"))) {
    document.execCommand(kind);
    return;
  }
  return doc();
}
