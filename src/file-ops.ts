import { engine } from "./engine-instance";
import { errorCode } from "./pdf-engine/errors";
import { t } from "./i18n";
import { getFs, type OpenedFile } from "./platform/fs";
import { askUnsaved, askYesNo } from "./platform/dialogs";
import { pickPdfs } from "./platform/platform";
import { useStore } from "./store";
import { refreshHistory } from "./features/edit-text/actions";

const set = useStore.getState().set;
let backedUp = false;
const recoveryKey = (name: string) => `${name}.recovery.pdf`;

function err(e: unknown) {
  console.error(e);
  const code = errorCode(e);
  const text = code === "INVALID" ? t("errInvalid") : code === "PASSWORD" ? t("errPassword") : t("errGeneric");
  set({ notice: { kind: "error", text } });
}

/**
 * Mevcut belge kaydedilmemişse sorar (Kaydet / Kaydetme / Vazgeç). true → devam edilebilir.
 * "Kaydet" seçilip kayıt tamamlanamazsa (ör. Farklı Kaydet iptal) devam edilmez.
 */
export async function confirmDiscard(): Promise<boolean> {
  if (!useStore.getState().dirty) return true;
  const c = await askUnsaved();
  if (c === "cancel") return false;
  if (c === "save") {
    await saveFile();
    return !useStore.getState().dirty;
  }
  return true;
}

export async function loadFile(f: OpenedFile): Promise<void> {
  if (!(await confirmDiscard())) return;
  const fs = await getFs();
  let data = f.data;
  let recovered = false;
  try {
    const rec = await fs.readRecovery(recoveryKey(f.name));
    if (rec && (await askYesNo(t("recover")))) {
      data = rec;
      recovered = true;
    }
  } catch (e) {
    return err(e);
  }
  await openData({ ...f, data }, recovered);
}

/** Belgeyi motora açar; parola gerekiyorsa parola penceresini gösterir (password ile yeniden çağrılır). */
export async function openData(f: OpenedFile, recovered: boolean, password?: string): Promise<boolean> {
  const fs = await getFs();
  try {
    await engine.open(f.data, password);
    const sizes = await engine.allPageSizes();
    backedUp = false;
    set({ fileName: f.name, path: f.path ?? null, sizes, currentPage: 0, version: useStore.getState().version + 1, editing: null, hits: [], notice: null, mode: "view", scrollTo: { page: 0, n: Date.now() }, passwordPrompt: null, protectedDoc: await engine.isProtected() });
    if (recovered) await engine.markDirty();
    requestAnimationFrame(() => {
      const el = document.getElementById("viewer");
      if (el && sizes[0]) set({ zoom: Math.min(1.5, (el.clientWidth - 32) / sizes[0].width) });
    });
    await refreshHistory();
    if (f.path) fs.pushRecent(f.path);
    return true;
  } catch (e) {
    if (errorCode(e) === "PASSWORD") {
      set({ passwordPrompt: { file: f, recovered, wrong: password !== undefined }, notice: null });
    } else err(e);
    return false;
  }
}

export async function openDialog(): Promise<void> {
  const f = await (await getFs()).openDialog();
  if (f) await loadFile(f);
}

export async function saveFile(forceAs = false): Promise<void> {
  const { path, fileName } = useStore.getState();
  if (!fileName) return;
  const fs = await getFs();
  try {
    const data = await engine.save();
    if (path && !forceAs) {
      await fs.save(path, data, { backup: !backedUp });
      backedUp = true;
    } else {
      const p = await fs.saveAsDialog(fileName, data);
      if (!p) return;
      set({ path: p, fileName: p.split(/[\\/]/).pop() ?? fileName });
      backedUp = true;
    }
    await engine.markSaved();
    await fs.clearRecovery(recoveryKey(fileName));
    set({ dirty: false, notice: { kind: "info", text: t("saved") } });
  } catch (e) {
    err(e);
  }
}

/** Otomatik kurtarma: kaydedilmemiş değişiklik varken 20 sn'de bir. */
export function startAutosave(): void {
  setInterval(async () => {
    const { dirty, fileName } = useStore.getState();
    if (!dirty || !fileName) return;
    try {
      await (await getFs()).writeRecovery(recoveryKey(fileName), await engine.save());
    } catch (e) {
      console.error(e);
    }
  }, 20000);
}

export async function undo(): Promise<void> {
  if (await engine.undo()) {
    set({ sizes: await engine.allPageSizes(), version: useStore.getState().version + 1, editing: null, selection: null });
    await refreshHistory();
  }
}
export async function redo(): Promise<void> {
  if (await engine.redo()) {
    set({ sizes: await engine.allPageSizes(), version: useStore.getState().version + 1, editing: null, selection: null });
    await refreshHistory();
  }
}

export async function runSearch(q: string): Promise<void> {
  const hits = await engine.search(q);
  set({ hits, hitIndex: 0, notice: q && !hits.length ? { kind: "info", text: t("noResults") } : null });
  if (hits.length) set({ scrollTo: { page: hits[0].page, y: hits[0].rects[0][1], n: Date.now() } });
}
export function stepHit(d: number): void {
  const { hits, hitIndex } = useStore.getState();
  if (!hits.length) return;
  const i = (hitIndex + d + hits.length) % hits.length;
  set({ hitIndex: i, scrollTo: { page: hits[i].page, y: hits[i].rects[0][1], n: Date.now() } });
}

export async function openRecent(path: string): Promise<void> {
  try {
    await loadFile(await (await getFs()).openPath(path));
  } catch (e) {
    err(e);
  }
}

/** Tek giriş noktası: argv, Finder "Birlikte Aç", Dock'a bırakma, sürükle-bırak. Uygulama tek belgeyle çalışır → ilk PDF açılır. */
export async function openFiles(paths: string[]): Promise<void> {
  const pdfs = pickPdfs(paths);
  if (!pdfs.length) return;
  if (pdfs.length > 1) set({ notice: { kind: "info", text: t("onlyFirst") } });
  await openRecent(pdfs[0]);
}

/** Başlangıçta bekleyen dosyaları açar ve çalışırken gelenleri dinler. Dönen işlev dinlemeyi bırakır. */
export async function startOpenFiles(): Promise<() => void> {
  const fs = await getFs();
  try {
    await openFiles(await fs.takeLaunchFiles());
  } catch (e) {
    err(e);
  }
  return fs.onOpenFiles((p) => void openFiles(p));
}
