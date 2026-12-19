import * as Comlink from "comlink";
import type { PdfEngine } from "./engine";

export type EngineApi = Comlink.Remote<PdfEngine>;

/** UI'nin PDF motoruna tek giriş noktası (Web Worker içinde çalışır). */
export function createEngine(): EngineApi {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  return Comlink.wrap<PdfEngine>(worker);
}
