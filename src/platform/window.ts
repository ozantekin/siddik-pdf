import { isTauri } from "./fs";

/**
 * Pencere kapatma korumasi. Tauri'de `beforeunload` kapatmayi durdurmaz; bu yuzden kapatma istegi
 * yakalanip `confirm()` cagrilir, true donerse pencere yok edilir. Tarayicida beforeunload kullanilir.
 */
export async function installCloseGuard(isDirty: () => boolean, confirm: () => Promise<boolean>): Promise<() => void> {
  if (!isTauri()) {
    const h = (e: BeforeUnloadEvent) => { if (isDirty()) e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }
  const { getCurrentWindow } = await import("@tauri-apps/api/window");
  const w = getCurrentWindow();
  return w.onCloseRequested(async (e) => {
    if (!isDirty()) return;
    e.preventDefault();
    if (await confirm()) await w.destroy();
  });
}
