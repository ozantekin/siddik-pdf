import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CallGuard, timeoutFor } from "./guard";
import { errorCode } from "./errors";

describe("zaman aşımı süreleri", () => {
  it("varsayılan 30 sn, belge büyüdükçe artar, 5 dk ile sınırlı, ağır işlemlerde 3 kat", () => {
    expect(timeoutFor("renderPage", 0)).toBe(30_000);
    expect(timeoutFor("renderPage", 50 * 1048576)).toBe(80_000);
    expect(timeoutFor("save", 50 * 1048576)).toBe(240_000);
    expect(timeoutFor("save", 500 * 1048576)).toBe(300_000);
  });
});

describe("CallGuard", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("zamanında biten çağrı normal döner", async () => {
    const onTimeout = vi.fn();
    const g = new CallGuard(onTimeout);
    const r = g.track("x", 1000, new Promise((res) => setTimeout(() => res(42), 100)));
    await vi.advanceTimersByTimeAsync(200);
    await expect(r).resolves.toBe(42);
    await vi.advanceTimersByTimeAsync(5000);
    expect(onTimeout).not.toHaveBeenCalled();
  });
  it("takılan çağrı süre sonunda reddedilir, Worker yeniden başlatılır, bekleyen DİĞER çağrılar da reddedilir", async () => {
    const onTimeout = vi.fn();
    const g = new CallGuard(onTimeout);
    const hang = g.track("save", 1000, new Promise(() => {}));
    const other = g.track("renderPage", 60_000, new Promise(() => {}));
    const a = hang.catch((e) => e), b = other.catch((e) => e);
    await vi.advanceTimersByTimeAsync(1001);
    expect(onTimeout).toHaveBeenCalledWith("save");
    expect(errorCode(await a)).toBe("TIMEOUT");
    expect(errorCode(await b)).toBe("TIMEOUT");
  });
  it("hata veren çağrı hatayı iletir ve sayaç temizlenir", async () => {
    const onTimeout = vi.fn();
    const g = new CallGuard(onTimeout);
    await expect(g.track("x", 1000, Promise.reject(new Error("boom")))).rejects.toThrow("boom");
    await vi.advanceTimersByTimeAsync(5000);
    expect(onTimeout).not.toHaveBeenCalled();
  });
});

import { trimHistory } from "./engine";
describe("geri alma bellek bütçesi", () => {
  const mk = (n: number, size: number) => Array.from({ length: n }, () => ({ length: size }));
  it("küçük belgede 50 adım sınırı geçerli", () => {
    const s = mk(60, 100_000);
    trimHistory(s, 400 * 1048576, 50);
    expect(s.length).toBe(50);
  });
  it("62 MB'lık belgede bütçe ≈ 6 adım bırakır", () => {
    const s = mk(20, 62 * 1048576);
    trimHistory(s, 400 * 1048576, 50);
    expect(s.length).toBe(6);
  });
  it("tek adım bütçeyi aşsa bile en az 1 adım tutulur", () => {
    const s = mk(3, 900 * 1048576);
    trimHistory(s, 400 * 1048576, 50);
    expect(s.length).toBe(1);
  });
});
