/** Değişiklik yapıldıktan kısa süre sonra kurtarma dosyasını yazar (çökmede en çok ~birkaç saniyelik iş kaybolur). */
export function createRecoveryScheduler(write: () => Promise<void>, delayMs = 1500) {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const run = async () => {
    timer = null;
    try { await write(); } catch { /* sonraki denemede yeniden */ }
  };
  return {
    schedule() {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void run(), delayMs);
    },
    /** Beklemeden hemen yaz (çökme anında). */
    async flush() {
      if (timer) clearTimeout(timer);
      await run();
    },
    cancel() { if (timer) clearTimeout(timer); timer = null; },
  };
}
