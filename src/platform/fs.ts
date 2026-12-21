import { uniquePaths } from "./platform";
export interface OpenedFile {
  name: string;
  path?: string; // Tauri'de gerçek yol; tarayıcıda yok
  data: Uint8Array;
}

export interface FileSystem {
  openDialog(): Promise<OpenedFile | null>;
  openImageDialog(): Promise<OpenedFile | null>;
  save(path: string, data: Uint8Array, opts: { backup: boolean }): Promise<void>;
  saveAsDialog(suggested: string, data: Uint8Array): Promise<string | null>;
  openPath(path: string): Promise<OpenedFile>;
  /** Başlangıçta (argv / Finder) gelen PDF yolları; çağrı kuyruğu boşaltır. */
  takeLaunchFiles(): Promise<string[]>;
  /** Uygulama çalışırken Finder/sürükle-bırak ile gelen dosyalar. Dönen işlev dinlemeyi bırakır. */
  onOpenFiles(cb: (paths: string[]) => void): Promise<() => void>;
  readRecent(): string[];
  pushRecent(path: string): void;
  writeRecovery(name: string, data: Uint8Array): Promise<void>;
  readRecovery(name: string): Promise<Uint8Array | null>;
  clearRecovery(name: string): Promise<void>;
  /** Uygulamaya özel gizli veri (ör. kayıtlı imzalar). Yalnızca bu bilgisayarda saklanır; log veya sorun paketine girmez. */
  readPrivate(name: string): Promise<string | null>;
  writePrivate(name: string, text: string): Promise<void>;
}

export { isTauri } from "./platform";
import { isTauri } from "./platform";

export async function getFs(): Promise<FileSystem> {
  if (isTauri()) return (await import("./fs.tauri")).tauriFs;
  return (await import("./fs.browser")).browserFs;
}

export function loadRecent(): string[] {
  try {
    return uniquePaths(JSON.parse(localStorage.getItem("recent") ?? "[]") as string[]);
  } catch {
    return [];
  }
}
export function storeRecent(path: string): void {
  const list = uniquePaths([path, ...loadRecent()]).slice(0, 10);
  localStorage.setItem("recent", JSON.stringify(list));
}
