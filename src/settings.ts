/** Kullanıcı ayarları (yalnızca bu bilgisayarda, localStorage). */
const KEY = "siddik.settings.v1";
export interface Settings { autoUpdateCheck: boolean }
const DEFAULTS: Settings = { autoUpdateCheck: true };

export function getSettings(): Settings {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>) }; } catch { return { ...DEFAULTS }; }
}
export function saveSettings(p: Partial<Settings>): Settings {
  const n = { ...getSettings(), ...p };
  try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* özel mod vb. */ }
  return n;
}
