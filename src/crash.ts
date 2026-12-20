import type { OpenedFile } from "./platform/fs";

export interface CrashDeps {
  state: () => { fileName: string | null; path: string | null };
  readRecovery: (name: string) => Promise<Uint8Array | null>;
  recoveryKey: (name: string) => string;
  openPath: (path: string) => Promise<OpenedFile>;
  open: (f: OpenedFile, recovered: boolean) => Promise<unknown>;
}

/** PDF Worker'ı çöküp yeniden başlatıldıktan sonra belgeyi kurtarma kopyasından (yoksa diskteki dosyadan) yeniden açar. */
export async function recoverAfterCrash(d: CrashDeps): Promise<"kurtarildi" | "diskten" | "yok"> {
  const { fileName, path } = d.state();
  if (!fileName) return "yok";
  const rec = await d.readRecovery(d.recoveryKey(fileName));
  if (rec) {
    await d.open({ name: fileName, path: path ?? undefined, data: rec }, true);
    return "kurtarildi";
  }
  if (path) {
    await d.open(await d.openPath(path), false);
    return "diskten";
  }
  return "yok";
}
