/** Kullanıcı ayarları (yalnızca bu bilgisayarda, localStorage). */
const KEY = "siddik.settings.v1";
export interface Settings { autoUpdateCheck: boolean; authorName: string; authorAsked: boolean; sigNoticeSeen: boolean; stampPrefs: Record<string, unknown> }
const DEFAULTS: Settings = { autoUpdateCheck: true, authorName: "", authorAsked: false, sigNoticeSeen: false, stampPrefs: {} };

export function getSettings(): Settings {
  try { return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>) }; } catch { return { ...DEFAULTS }; }
}
export function saveSettings(p: Partial<Settings>): Settings {
  const n = { ...getSettings(), ...p };
  try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* özel mod vb. */ }
  return n;
}
