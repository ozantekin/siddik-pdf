import { describe, expect, it } from "vitest";
import { DAY, justUpdated, shouldAutoCheck, shouldNotify, snoozeFor, type UpdateMemory } from "./update-policy";

const mem = (p: Partial<UpdateMemory> = {}): UpdateMemory => ({ lastCheck: 0, snooze: null, lastRunVersion: null, ...p });

describe("güncelleme zamanlaması", () => {
  it("günde en fazla bir kez otomatik denetler", () => {
    const now = 10 * DAY;
    expect(shouldAutoCheck(true, mem({ lastCheck: now - 3600_000 }), now)).toBe(false);
    expect(shouldAutoCheck(true, mem({ lastCheck: now - DAY - 1 }), now)).toBe(true);
    expect(shouldAutoCheck(true, mem(), now)).toBe(true);
  });
  it("ayar kapalıysa otomatik denetlemez", () => expect(shouldAutoCheck(false, mem(), 10 * DAY)).toBe(false));
  it("'Sonra' 3 gün susturur, o sürüm için; yeni sürüm gelirse yine bildirir; elle denetim her zaman gösterir", () => {
    const now = 100 * DAY;
    const m = mem({ snooze: snoozeFor("1.2.0", now) });
    expect(shouldNotify("1.2.0", m, now + 2 * DAY, false)).toBe(false);
    expect(shouldNotify("1.2.0", m, now + 3 * DAY + 1, false)).toBe(true);
    expect(shouldNotify("1.3.0", m, now + DAY, false)).toBe(true);
    expect(shouldNotify("1.2.0", m, now + DAY, true)).toBe(true);
  });
  it("güncellemeden sonra ilk açılışı fark eder", () => {
    expect(justUpdated(mem({ lastRunVersion: "1.1.0" }), "1.2.0")).toBe(true);
    expect(justUpdated(mem({ lastRunVersion: "1.2.0" }), "1.2.0")).toBe(false);
    expect(justUpdated(mem(), "1.2.0")).toBe(false); // ilk kurulum
  });
});
