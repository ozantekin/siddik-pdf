import { invoke } from "@tauri-apps/api/core";
import { open, save as saveDialog } from "@tauri-apps/plugin-dialog";
import { BaseDirectory, copyFile, exists, mkdir, readFile, remove, rename, writeFile } from "@tauri-apps/plugin-fs";
import { loadRecent, storeRecent, type FileSystem } from "./fs";

const baseName = (p: string) => p.split(/[\\/]/).pop() ?? "belge.pdf";
const AD = { baseDir: BaseDirectory.AppData };

async function ensureDir(dir: string) {
  if (!(await exists(dir, AD))) await mkdir(dir, { ...AD, recursive: true });
}

export const tauriFs: FileSystem = {
  async openDialog() {
    const p = await open({ multiple: false, filters: [{ name: "PDF", extensions: ["pdf"] }] });
    if (!p || Array.isArray(p)) return null;
    return { name: baseName(p), path: p, data: await readFile(p) };
  },

  async openImageDialog() {
    const p = await open({ multiple: false, filters: [{ name: "Görsel", extensions: ["png", "jpg", "jpeg"] }] });
    if (!p || Array.isArray(p)) return null;
    return { name: baseName(p), path: p, data: await readFile(p) };
  },

  /** Atomik kayıt: geçici dosyaya yaz → yerine taşı. İlk kayıtta yedek AppData/backups içine alınır. */
  async save(path, data, { backup }) {
    if (backup && (await exists(path))) {
      await ensureDir("backups");
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      await copyFile(path, `backups/${stamp}_${baseName(path)}`, { fromPathBaseDir: undefined, toPathBaseDir: BaseDirectory.AppData });
    }
    const tmp = `${path}.siddik-tmp`;
    await writeFile(tmp, data);
    await rename(tmp, path);
  },

  async saveAsDialog(suggested, data) {
    const p = await saveDialog({ defaultPath: suggested, filters: [{ name: "PDF", extensions: ["pdf"] }] });
    if (!p) return null;
    await writeFile(p, data);
    return p;
  },

  async openPath(path) {
    return { name: baseName(path), path, data: await readFile(path) };
  },
  async launchFile() {
    return await invoke<string | null>("launch_file");
  },
  readRecent: loadRecent,
  pushRecent: storeRecent,

  async writeRecovery(name, data) {
    await ensureDir("recovery");
    await writeFile(`recovery/${name}`, data, AD);
  },
  async readRecovery(name) {
    const f = `recovery/${name}`;
    return (await exists(f, AD)) ? await readFile(f, AD) : null;
  },
  async clearRecovery(name) {
    const f = `recovery/${name}`;
    if (await exists(f, AD)) await remove(f, AD);
  },
};
