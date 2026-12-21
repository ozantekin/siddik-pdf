import { scrub } from "./scrub";
import { engine } from "../engine-instance";
import { isTauri } from "../platform/platform";
import { useStore } from "../store";

const pad = (n: number) => String(n).padStart(2, "0");
export const stampOf = (d = new Date()): string => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;

/** Masaüstüne tanılama zip'i yazar ve yolunu döndürür. Hiçbir şey ağa gönderilmez. */
export async function buildReport(opts: { what: string; happened: string; includePdf: boolean }): Promise<string> {
  if (!isTauri()) throw new Error("Bu özellik masaüstü uygulamasında çalışır.");
  const { invoke } = await import("@tauri-apps/api/core");
  const { getVersion } = await import("@tauri-apps/api/app");
  const stamp = stampOf();
  let pdfTmp: string | null = null;
  const st = useStore.getState();
  if (opts.includePdf && st.fileName) {
    const { appDataDir, join } = await import("@tauri-apps/api/path");
    const { BaseDirectory, exists, mkdir, writeFile } = await import("@tauri-apps/plugin-fs");
    if (!(await exists("tmp", { baseDir: BaseDirectory.AppData }))) await mkdir("tmp", { baseDir: BaseDirectory.AppData, recursive: true });
    await writeFile(`tmp/rapor-${stamp}.pdf`, await engine.save(), { baseDir: BaseDirectory.AppData });
    pdfTmp = await join(await appDataDir(), "tmp", `rapor-${stamp}.pdf`);
  }
  const info = [
    `sürüm: ${await getVersion()}`,
    `tarayıcı motoru: ${navigator.userAgent}`,
    `dil: ${navigator.language}`,
    `ekran: ${window.screen.width}x${window.screen.height} @${window.devicePixelRatio}x`,
    `belge açık: ${st.fileName ? "evet" : "hayır"}; mod: ${st.mode}; kaydedilmemiş: ${st.dirty ? "evet" : "hayır"}`,
  ].join("\n") + "\n";
  const notes = `NE YAPMAYA ÇALIŞIYORDUNUZ?\n${scrub(opts.what.trim(), 4000)}\n\nNE OLDU?\n${scrub(opts.happened.trim(), 4000)}\n\nPDF eklendi: ${pdfTmp ? "evet" : "hayır"}\n`;
  return invoke<string>("create_report", { stamp, notes, info, pdfTmp });
}

export async function revealFile(path: string): Promise<void> {
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("reveal_path", { path });
}
