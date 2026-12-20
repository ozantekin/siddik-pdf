import * as Comlink from "comlink";
import type { PdfEngine } from "./engine";

export type EngineApi = Comlink.Remote<PdfEngine>;

/**
 * UI'nin PDF motoruna tek giriş noktası (Web Worker içinde çalışır).
 * Worker'ın WASM başlatması bitmeden gönderilen çağrılar kaybolabildiği için her çağrı "hazır" iletisini bekler.
 */
export function createEngine(): EngineApi {
  const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  const ready = new Promise<void>((resolve) => {
    const onMsg = (e: MessageEvent) => {
      if (e.data === "siddik-engine-ready") {
        worker.removeEventListener("message", onMsg);
        resolve();
      }
    };
    worker.addEventListener("message", onMsg);
  });
  const remote = Comlink.wrap<PdfEngine>(worker);
  return new Proxy({} as EngineApi, {
    get: (_t, prop) => (...args: unknown[]) => ready.then(() => (remote as unknown as Record<string | symbol, (...a: unknown[]) => unknown>)[prop](...args)),
  });
}
