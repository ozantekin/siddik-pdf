import { loadRecent, storeRecent, type FileSystem, type OpenedFile } from "./fs";

// Tarayıcı modu (test/geliştirme): dosya seç → indir. Kurtarma localStorage/IndexedDB yerine bellek+localStorage.
function pickFile(accept = "application/pdf"): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = accept;
    inp.onchange = async () => {
      const f = inp.files?.[0];
      resolve(f ? { name: f.name, data: new Uint8Array(await f.arrayBuffer()) } : null);
    };
    inp.click();
  });
}

function download(name: string, data: Uint8Array): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data as BlobPart], { type: "application/pdf" }));
  a.download = name;
  a.click();
}

const recovery = new Map<string, Uint8Array>();

export const browserFs: FileSystem = {
  openDialog: () => pickFile(),
  openImageDialog: () => pickFile("image/png,image/jpeg"),
  async save(path, data) {
    download(path.split("/").pop() ?? "belge.pdf", data);
  },
  async saveAsDialog(suggested, data) {
    download(suggested, data);
    return suggested;
  },
  async openPath() {
    throw new Error("Tarayıcı modunda yol ile açma yok");
  },
  async takeLaunchFiles() {
    return [];
  },
  async onOpenFiles() {
    return () => {};
  },
  readRecent: loadRecent,
  pushRecent: storeRecent,
  async writeRecovery(name, data) {
    recovery.set(name, data);
  },
  async readRecovery(name) {
    return recovery.get(name) ?? null;
  },
  async readPrivate(name) {
    return localStorage.getItem(`private.${name}`);
  },
  async writePrivate(name, text) {
    localStorage.setItem(`private.${name}`, text);
  },
  async clearRecovery(name) {
    recovery.delete(name);
  },
};
