import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { open, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { BaseDirectory, copyFile, exists, mkdir, readFile, remove, rename, writeFile } from "@tauri-apps/plugin-fs";
import { loadRecent, storeRecent, type FileSystem } from "./fs";
import { baseName as base, pickPdfs } from "./platform";
import { fitName, siblingPath } from "./filename";

const baseName = (p: string) => base(p) || "belge.pdf";
/** Kullanıcının seçtiği yola izin ver (genel fs kapsamı yalnızca AppData). */
const grant = (path: string) => invoke("grant_path", { path });
const AD = { baseDir: BaseDirectory.AppData };

async function ensureDir(dir: string) {
  if (!(await exists(dir, AD))) await mkdir(dir, { ...AD, recursive: true });
}

export const tauriFs: FileSystem = {
  async openDialog() {
    const p = await open({ multiple: false, filters: [{ name: "PDF", extensions: ["pdf"] }] });
    if (!p || Array.isArray(p)) return null;
    await grant(p);
    return { name: baseName(p), path: p, data: await readFile(p) };
  },

  async openImageDialog() {
    const p = await open({ multiple: false, filters: [{ name: "Görsel", extensions: ["png", "jpg", "jpeg"] }] });
    if (!p || Array.isArray(p)) return null;
    await grant(p);
    return { name: baseName(p), path: p, data: await readFile(p) };
  },

  /** Atomik kayıt: geçici dosyaya yaz → yerine taşı. İlk kayıtta yedek AppData/backups içine alınır. */
  async save(path, data, { backup }) {
    if (backup && (await exists(path))) {
      await ensureDir("backups");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      await copyFile(path, `backups/${stamp}_${fitName(baseName(path), stamp.length + 1)}`, { fromPathBaseDir: undefined, toPathBaseDir: BaseDirectory.AppData });
    }
    await grant(path);
    // Ad sınıra yakınsa geçici dosya adı kısaltılır; kısaltılmış ad için de izin istenir.
    const tmp = siblingPath(path, ".siddik-tmp");
    if (tmp !== `${path}.siddik-tmp`) await grant(tmp);
    await writeFile(tmp, data);
    await rename(tmp, path);
  },

  async saveAsDialog(suggested, data) {
    const p = await saveDialog({ defaultPath: suggested, filters: [{ name: "PDF", extensions: ["pdf"] }] });
    if (!p) return null;
    await grant(p);
    await writeFile(p, data);
    return p;
  },

  async openPath(path) {
    await grant(path);
    return { name: baseName(path), path, data: await readFile(path) };
  },
  async takeLaunchFiles() {
    return pickPdfs(await invoke<string[]>("take_launch_files"));
  },
  async onOpenFiles(cb) {
    const offs: (() => void)[] = [];
    // Finder / Dock / ikinci örnek: Rust kuyruğa koyar ve "open-files" yayar.
    offs.push(await listen("open-files", async () => cb(pickPdfs(await invoke<string[]>("take_launch_files")))));
    // Pencereye sürükle-bırak (Tauri'de HTML onDrop dosya vermez).
    offs.push(await getCurrentWebview().onDragDropEvent((e) => {
      if (e.payload.type === "drop") { const l = pickPdfs(e.payload.paths); if (l.length) cb(l); }
    }));
    return () => offs.forEach((f) => f());
  },
  readRecent: loadRecent,
  pushRecent: storeRecent,

  async writeRecovery(name, data) {
    await ensureDir("recovery");
    await writeFile(`recovery/${fitName(name)}`, data, AD);
  },
  async readRecovery(name) {
    const f = `recovery/${fitName(name)}`;
    return (await exists(f, AD)) ? await readFile(f, AD) : null;
  },
  async readPrivate(name) {
    const f = `private/${name}`;
    return (await exists(f, AD)) ? new TextDecoder().decode(await readFile(f, AD)) : null;
  },
  async writePrivate(name, text) {
    await ensureDir("private");
    await writeFile(`private/${name}`, new TextEncoder().encode(text), AD);
  },
  async clearRecovery(name) {
    const f = `recovery/${fitName(name)}`;
    if (await exists(f, AD)) await remove(f, AD);
  },
};
