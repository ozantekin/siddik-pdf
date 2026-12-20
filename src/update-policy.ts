/** Güncelleme zamanlaması: saf mantık (test edilebilir). */
export const DAY = 24 * 3600 * 1000;
export const SNOOZE_DAYS = 3;

export interface UpdateMemory { lastCheck: number; snooze: { version: string; until: number } | null; lastRunVersion: string | null }

/** Açılıştan sonra otomatik denetim yapılmalı mı? (ayar açık + son denetimden ≥ 1 gün) */
export function shouldAutoCheck(auto: boolean, mem: UpdateMemory, now: number): boolean {
  return auto && now - mem.lastCheck >= DAY;
}
/** Bulunan sürüm için bildirim gösterilmeli mi? (elle denetimde her zaman; otomatikte "Sonra" süresi bitmiş olmalı) */
export function shouldNotify(version: string, mem: UpdateMemory, now: number, manual: boolean): boolean {
  if (manual) return true;
  return !(mem.snooze && mem.snooze.version === version && now < mem.snooze.until);
}
export const snoozeFor = (version: string, now: number) => ({ version, until: now + SNOOZE_DAYS * DAY });

/** Güncellemeden sonraki ilk açılış: önceki kayıtlı sürüm var ve farklıysa true. */
export function justUpdated(mem: UpdateMemory, current: string): boolean {
  return !!mem.lastRunVersion && mem.lastRunVersion !== current;
}

const KEY = "siddik.update.v1";
export function loadMemory(): UpdateMemory {
  try { return { lastCheck: 0, snooze: null, lastRunVersion: null, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<UpdateMemory>) }; } catch { return { lastCheck: 0, snooze: null, lastRunVersion: null }; }
}
export function saveMemory(p: Partial<UpdateMemory>): UpdateMemory {
  const n = { ...loadMemory(), ...p };
  try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* yoksay */ }
  return n;
}
