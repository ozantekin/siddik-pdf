import * as Comlink from "comlink";
import type { PdfEngine } from "./engine";

export type EngineApi = Comlink.Remote<PdfEngine>;

/**
 * UI'nin PDF motoruna tek giriş noktası (Web Worker içinde çalışır).
 * Worker'ın WASM başlatması bitmeden gönderilen çağrılar kaybolabildiği için her çağrı "hazır" iletisini bekler.
 */
export function createEngine(onCrash?: (e: unknown) => void): EngineApi {
  let worker: Worker;
  let ready: Promise<void>;
  let remote: Comlink.Remote<PdfEngine>;
  const spawn = () => {
    const w = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker = w;
    ready = new Promise<void>((resolve) => {
      const onMsg = (e: MessageEvent) => {
        if (e.data === "siddik-engine-ready") {
          w.removeEventListener("message", onMsg);
          resolve();
        }
      };
      w.addEventListener("message", onMsg);
    });
    remote = Comlink.wrap<PdfEngine>(w);
    // Worker çökerse (yakalanmamış hata) uygulama ayakta kalır: yeni worker açılır, çağıran bilgilendirilir.
    const crashed = (e: unknown) => {
      if (worker !== w) return;
      w.terminate();
      spawn();
      onCrash?.(e);
    };
    w.addEventListener("error", (e) => crashed(e.error ?? e.message));
    w.addEventListener("messageerror", crashed);
  };
  spawn();
  return new Proxy({} as EngineApi, {
    get: (_t, prop) => (...args: unknown[]) => ready.then(() => (remote as unknown as Record<string | symbol, (...a: unknown[]) => unknown>)[prop](...args)),
  });
}
