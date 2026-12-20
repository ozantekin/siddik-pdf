import * as Comlink from "comlink";
import type { PdfEngine } from "./engine";
import { EngineError } from "./errors";
import { CallGuard, timeoutFor } from "./guard";

export type EngineApi = Comlink.Remote<PdfEngine>;

/**
 * UI'nin PDF motoruna tek giriş noktası (Web Worker içinde çalışır).
 * Worker'ın WASM başlatması bitmeden gönderilen çağrılar kaybolabildiği için her çağrı "hazır" iletisini bekler.
 */
export function createEngine(onCrash?: (e: unknown) => void): EngineApi {
  let worker: Worker;
  let ready: Promise<void>;
  let remote: Comlink.Remote<PdfEngine>;
  let docBytes = 0;
  let queue: Promise<void> = Promise.resolve();
  const guard = new CallGuard((method) => {
    // Süre aşıldı: takılan Worker öldürülür, yenisi başlatılır; arayüz belgeyi kurtarma kopyasından yeniden açar.
    worker.terminate();
    spawn();
    onCrash?.(new EngineError("TIMEOUT", `${method} zaman aşımı`));
  });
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
      guard.rejectAll(new Error("Motor beklenmedik biçimde durdu."));
      spawn();
      onCrash?.(e);
    };
    w.addEventListener("error", (e) => crashed(e.error ?? e.message));
    w.addEventListener("messageerror", crashed);
  };
  spawn();
  return new Proxy({} as EngineApi, {
    get: (_t, prop) => (...args: unknown[]) => {
      const method = String(prop);
      if (method === "open" && args[0] instanceof Uint8Array) docBytes = args[0].length;
      // Çağrılar sırayla yürütülür (Worker zaten tek iş parçacıklı): süre, çağrının KUYRUKTA beklemesini değil çalışmasını ölçer.
      const run = () => guard.track(method, timeoutFor(method, docBytes), ready.then(() => (remote as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[method](...args)));
      const p = queue.then(run, run);
      queue = p.then(() => undefined, () => undefined);
      return p;
    },
  });
}
