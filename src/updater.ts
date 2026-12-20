import { isTauri } from "./platform/platform";
import { logError, logInfo, logWarn } from "./diagnostics/logger";
import { getSettings } from "./settings";
import { justUpdated, loadMemory, saveMemory, shouldAutoCheck, shouldNotify, snoozeFor } from "./update-policy";
import { useStore } from "./store";
import { saveFile } from "./file-ops";

export interface UpdateInfo { version: string; current: string; notes: string; date: string }
export type UpdateUi =
  | { state: "available"; info: UpdateInfo; misplaced: boolean }
  | { state: "downloading"; info: UpdateInfo; done: number; total: number }
  | { state: "ready"; info: UpdateInfo }
  | { state: "installed"; version: string }
  | { state: "dirty"; info: UpdateInfo }
  | { state: "error"; message: string }
  | { state: "justUpdated"; version: string }
  | null;

const set = (ui: UpdateUi) => useStore.setState({ update: ui });
const invoke = async <T,>(cmd: string, args?: Record<string, unknown>): Promise<T> => (await import("@tauri-apps/api/core")).invoke<T>(cmd, args);
export const releaseUrl = (v: string) => `https://github.com/ozantekin/siddik-pdf/releases/tag/v${v}`;

let busy = false;
const notice = (text: string, kind: "info" | "warn" | "error" = "info") => useStore.setState({ notice: { kind, text } });

/** Elle (menü / Hakkında) veya otomatik denetim. Çevrimdışıyken otomatikte sessiz kalır. */
export async function checkNow(manual: boolean): Promise<void> {
  if (!isTauri() || busy) {
    if (manual && !isTauri()) notice("Güncelleme denetimi yalnızca masaüstü uygulamasında çalışır.", "warn");
    return;
  }
  busy = true;
  const mem0 = loadMemory();
  try {
    const info = await invoke<UpdateInfo | null>("update_check");
    saveMemory({ lastCheck: Date.now() });
    if (!info) {
      logInfo("guncelleme_denetimi", { sonuc: "guncel" });
      if (manual) notice("Sıddık PDF güncel.");
      return;
    }
    logInfo("guncelleme_denetimi", { sonuc: "yeni_surum", surum: info.version });
    if (!shouldNotify(info.version, mem0, Date.now(), manual)) return;
    const misplaced = !(await invoke<boolean>("install_location_ok"));
    set({ state: "available", info, misplaced });
    if (await invoke<boolean>("e2e_auto")) { await updateNow(); await installAndRestart(); }
  } catch (e) {
    logWarn("guncelleme_denetimi_basarisiz", { hata: String(e).slice(0, 200) });
    if (manual) set({ state: "error", message: "Güncelleme denetlenemedi. Daha sonra tekrar denenecek." });
  } finally {
    busy = false;
  }
}

export function later(): void {
  const u = useStore.getState().update;
  if (u && "info" in u) saveMemory({ snooze: snoozeFor(u.info.version, Date.now()) });
  set(null);
}

/** "Şimdi Güncelle": kaydedilmemiş iş varsa önce kaydetmeyi önerir; indirir ve imzayı doğrular, kurmadan önce tekrar sorar. */
export async function updateNow(afterSave = false): Promise<void> {
  const u = useStore.getState().update;
  if (!u || !("info" in u)) return;
  const info = u.info;
  if (useStore.getState().dirty && !afterSave) { set({ state: "dirty", info }); return; }
  set({ state: "downloading", info, done: 0, total: 0 });
  const { listen } = await import("@tauri-apps/api/event");
  const off = await listen<[number, number]>("update-progress", (e) => {
    const cur = useStore.getState().update;
    if (cur?.state === "downloading") set({ ...cur, done: e.payload[0], total: e.payload[1] });
  });
  try {
    await invoke("update_download");
    logInfo("guncelleme_indirildi", { surum: info.version });
    set({ state: "ready", info });
  } catch (e) {
    logError("guncelleme_basarisiz", e, { asama: "indirme/imza" });
    set({ state: "error", message: "Güncelleme indirilemedi veya doğrulanamadı; kurulmadı. Daha sonra tekrar denenecek." });
  } finally { off(); }
}

export async function saveThenUpdate(): Promise<void> {
  await saveFile();
  if (useStore.getState().dirty) { set(null); return; } // kaydedilemedi: güncelleme yapılmaz
  await updateNow(true);
}

/** Kullanıcı onayladıktan sonra kurar ve yeniden başlatır. */
export async function installAndRestart(): Promise<void> {
  const u = useStore.getState().update;
  if (!u || u.state !== "ready") return;
  if (useStore.getState().dirty) { set({ state: "dirty", info: u.info }); return; }
  try {
    localStorage.setItem("siddik.update.pending", u.info.version);
    await invoke("update_install"); // Windows: kurulum başlayınca uygulama kapanır
    logInfo("guncelleme_kuruldu", { surum: u.info.version });
    await invoke("restart_app");
  } catch (e) {
    logError("guncelleme_basarisiz", e, { asama: "kurulum" });
    localStorage.removeItem("siddik.update.pending");
    set({ state: "error", message: "Güncelleme kurulamadı. Programınız olduğu gibi duruyor; daha sonra tekrar denenecek." });
  }
}

/** Açılışta: "güncellendi" bildirimi + 10 sn sonra (günde bir) sessiz denetim. */
export function startUpdater(): () => void {
  if (!isTauri()) return () => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  void (async () => {
    const cur = await (await import("@tauri-apps/api/app")).getVersion();
    const mem = loadMemory();
    if (justUpdated(mem, cur) || localStorage.getItem("siddik.update.pending") === cur) set({ state: "justUpdated", version: cur });
    localStorage.removeItem("siddik.update.pending");
    saveMemory({ lastRunVersion: cur });
    logInfo("acilis", { surum: cur });
    if (await invoke<boolean>("e2e_auto") || shouldAutoCheck(getSettings().autoUpdateCheck, mem, Date.now())) timer = setTimeout(() => void checkNow(false), 10_000);
  })();
  return () => timer && clearTimeout(timer);
}
