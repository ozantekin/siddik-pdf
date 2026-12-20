import { engine } from "../../engine-instance";
import { logError, logInfo } from "../../diagnostics/logger";
import { isMac, isTauri } from "../../platform/platform";
import { useStore } from "../../store";
import { printCss, printScale } from "./print-utils";
export { pagesFor, printCss, printScale, type PrintRange } from "./print-utils";

let cancelled = false;
export const cancelPrint = (): void => { cancelled = true; };

export function releasePrintJob(): void {
  const j = useStore.getState().printJob;
  j?.urls.forEach((u) => URL.revokeObjectURL(u));
  useStore.getState().set({ printJob: null });
}

/** Seçilen sayfaları 300 DPI çizer, gizli yazdırma alanına koyar ve sistemin yazdırma penceresini açar. */
export async function startPrint(pages: number[], fit: boolean, onProgress: (done: number) => void): Promise<void> {
  const { sizes, set } = useStore.getState();
  releasePrintJob();
  cancelled = false;
  const urls: string[] = [];
  const t0 = performance.now();
  try {
    for (let k = 0; k < pages.length; k++) {
      if (cancelled) throw new Error("iptal");
      const p = pages[k];
      const png = await engine.renderPage(p, printScale(sizes[p].width, sizes[p].height));
      urls.push(URL.createObjectURL(new Blob([png.slice().buffer], { type: "image/png" })));
      onProgress(k + 1);
    }
    set({ printJob: { urls, sizes: pages.map((p) => sizes[p]) } });
    // Görseller çözülsün (yoksa boş sayfa çıkar), sonra yazdır.
    await Promise.all(urls.map((u) => { const i = new Image(); i.src = u; return i.decode(); }));
    let style = document.getElementById("print-style") as HTMLStyleElement | null;
    if (!style) { style = document.createElement("style"); style.id = "print-style"; document.head.appendChild(style); }
    style.textContent = printCss(sizes[pages[0]], fit);
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    logInfo("yazdir", { sayfa: pages.length, sureMs: Math.round(performance.now() - t0) });
    if (isTauri() && isMac) (await import("@tauri-apps/api/core")).invoke("print_webview");
    else window.print();
  } catch (e) {
    urls.forEach((u) => URL.revokeObjectURL(u));
    set({ printJob: null });
    if (!cancelled) logError("yazdir_hatasi", e);
    throw e;
  }
}
