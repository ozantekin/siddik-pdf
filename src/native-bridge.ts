import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import { runCommand, type MenuId } from "./commands";
import { confirmDiscard } from "./file-ops";
import { loadRecent } from "./platform/fs";
import { baseName, isTauri } from "./platform/platform";
import { t } from "./i18n";
import { useStore } from "./store";

/**
 * Tauri kabuğuyla köprü: yerel menü olayları, çıkış onayı, belge durumunun (menü/başlık/çıkış koruması) bildirimi.
 * Tarayıcı modunda hiçbir şey yapmaz. Dönen işlev her şeyi geri alır.
 */
export async function installNativeBridge(): Promise<() => void> {
  if (!isTauri()) return () => {};
  const offs: (() => void)[] = [];
  offs.push(await listen<string>("menu", (e) => void runCommand(e.payload as MenuId, "menu")));
  offs.push(await listen("quit-requested", async () => {
    if (await confirmDiscard()) await invoke("quit_app");
  }));

  const push = () => {
    const s = useStore.getState();
    void invoke("set_document_state", {
      hasDoc: !!s.fileName, dirty: s.dirty, canUndo: s.canUndo, canRedo: s.canRedo,
      title: s.fileName ?? t("app"),
    });
  };
  const pushRecent = () => void invoke("set_recent_menu", { names: loadRecent().map(baseName) });
  push();
  pushRecent();
  offs.push(useStore.subscribe((s, prev) => {
    if (s.fileName !== prev.fileName || s.dirty !== prev.dirty || s.canUndo !== prev.canUndo || s.canRedo !== prev.canRedo) push();
    if (s.fileName !== prev.fileName) setTimeout(pushRecent, 0); // pushRecent dosya açıldıktan sonra yazılır
  }));
  return () => offs.forEach((f) => f());
}
