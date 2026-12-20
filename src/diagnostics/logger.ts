import { isTauri } from "../platform/platform";
import { describeError, formatLine } from "./scrub";

type Fields = Record<string, string | number | boolean>;
let sink: (line: string) => void | Promise<void> = defaultSink;
const buffer: string[] = []; // son satırlar (bellekte), tarayıcı modunda ve test için

function defaultSink(line: string): void {
  buffer.push(line);
  if (buffer.length > 500) buffer.shift();
  if (isTauri()) void import("@tauri-apps/api/core").then(({ invoke }) => invoke("write_log", { line })).catch(() => {});
}

export const setLogSink = (f: typeof sink): void => { sink = f; };
export const recentLog = (): string[] => [...buffer];

function emit(level: "bilgi" | "uyarı" | "hata", event: string, fields?: Fields): void {
  try { void sink(formatLine(level, event, fields)); } catch { /* günlük hiçbir zaman uygulamayı bozmaz */ }
}
export const logInfo = (event: string, fields?: Fields): void => emit("bilgi", event, fields);
export const logWarn = (event: string, fields?: Fields): void => emit("uyarı", event, fields);
export const logError = (event: string, e: unknown, fields?: Fields): void => emit("hata", event, { ...fields, hata: describeError(e) });
