import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecoveryScheduler } from "./recovery";
import { recoverAfterCrash } from "./crash";

describe("otomatik kurtarma", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("değişiklikten kısa süre sonra kurtarma dosyası yazılır; art arda değişiklikler tek yazıma iner", async () => {
    const write = vi.fn(async () => {});
    const s = createRecoveryScheduler(write, 1500);
    s.schedule(); s.schedule(); s.schedule();
    expect(write).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1600);
    expect(write).toHaveBeenCalledTimes(1);
  });
  it("flush beklemeden yazar (çökme anı)", async () => {
    const write = vi.fn(async () => {});
    const s = createRecoveryScheduler(write, 1500);
    s.schedule();
    await s.flush();
    expect(write).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5000);
    expect(write).toHaveBeenCalledTimes(1);
  });
  it("yazma hatası uygulamayı bozmaz", async () => {
    const s = createRecoveryScheduler(async () => { throw new Error("disk dolu"); });
    await expect(s.flush()).resolves.toBeUndefined();
  });
});

describe("çökme sonrası kurtarma", () => {
  const data = new Uint8Array([1, 2, 3]);
  const base = { recoveryKey: (n: string) => `${n}.recovery.pdf`, openPath: vi.fn(async () => ({ name: "a.pdf", path: "/x/a.pdf", data })) };
  it("kurtarma dosyası varsa onu açar ve 'kurtarılmış' işaretler", async () => {
    const open = vi.fn(async () => {});
    const r = await recoverAfterCrash({ ...base, state: () => ({ fileName: "a.pdf", path: "/x/a.pdf" }), readRecovery: async (n) => (n === "a.pdf.recovery.pdf" ? data : null), open });
    expect(r).toBe("kurtarildi");
    expect(open).toHaveBeenCalledWith({ name: "a.pdf", path: "/x/a.pdf", data }, true);
  });
  it("kurtarma yoksa diskteki dosyayı açar", async () => {
    const open = vi.fn(async () => {});
    expect(await recoverAfterCrash({ ...base, state: () => ({ fileName: "a.pdf", path: "/x/a.pdf" }), readRecovery: async () => null, open })).toBe("diskten");
    expect(open).toHaveBeenCalledWith(expect.anything(), false);
  });
  it("belge yoksa bir şey yapmaz", async () => {
    const open = vi.fn();
    expect(await recoverAfterCrash({ ...base, state: () => ({ fileName: null, path: null }), readRecovery: async () => null, open })).toBe("yok");
    expect(open).not.toHaveBeenCalled();
  });
});
