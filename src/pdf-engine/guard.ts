import { EngineError } from "./errors";

/** Ağır işlemler (büyük belgede yavaş olabilir) için süre çarpanı. */
const HEAVY = new Set(["open", "save", "compress", "estimateCompression", "insertPagesFrom", "applyOcrText", "addImage", "replaceImage", "protect", "stampAll", "extractPages"]);

/** Zaman aşımı: 30 sn + belge MB başına 1 sn (en çok 5 dk); ağır işlemlerde 3 kat. */
export function timeoutFor(method: string, docBytes: number, base = 30_000): number {
  const ms = base + Math.round(docBytes / 1048576) * 1000;
  return Math.min(300_000, HEAVY.has(method) ? ms * 3 : ms);
}

/**
 * Devam eden motor çağrılarını izler. Süre aşılırsa `onTimeout` çağrılır (Worker'ı yeniden başlatır) ve
 * bekleyen TÜM çağrılar reddedilir; böylece arayüz hiçbir zaman sonsuza dek beklemez.
 */
export class CallGuard {
  private pending = new Set<(e: unknown) => void>();
  private onTimeout: (method: string) => void;
  private setT: typeof setTimeout;
  private clearT: typeof clearTimeout;
  constructor(onTimeout: (method: string) => void, setT: typeof setTimeout = setTimeout, clearT: typeof clearTimeout = clearTimeout) {
    this.onTimeout = onTimeout;
    // Tarayıcıda setTimeout, window dışında bir nesneden çağrılırsa "Illegal invocation" verir: çağrıyı sarmalarız.
    this.setT = ((fn: () => void, ms: number) => setT(fn, ms)) as typeof setTimeout;
    this.clearT = ((id: ReturnType<typeof setTimeout>) => clearT(id)) as typeof clearTimeout;
  }

  track<T>(method: string, ms: number, p: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const timer = this.setT(() => {
        this.onTimeout(method);
        this.rejectAll(new EngineError("TIMEOUT", "İşlem çok uzun sürdü ve durduruldu."));
      }, ms);
      const fail = (e: unknown) => { this.clearT(timer); this.pending.delete(fail); reject(e); };
      this.pending.add(fail);
      p.then(
        (v) => { this.clearT(timer); this.pending.delete(fail); resolve(v); },
        (e) => fail(e),
      );
    });
  }

  rejectAll(e: unknown): void {
    for (const f of [...this.pending]) f(e);
  }
}
