import { isMac } from "./platform/platform";

/**
 * Tüm kısayollar tek yerde. `mod` macOS'ta ⌘ (Command), Windows/Linux'ta Ctrl demektir.
 * Biçim: "mod+shift+z". Özel tuş adları: plus, minus, equal, enter, backspace, delete.
 */
export type CommandId =
  | "open" | "save" | "saveAs" | "print" | "closeDoc" | "quit"
  | "undo" | "redo" | "find" | "findNext" | "findPrev"
  | "zoomIn" | "zoomOut" | "fitWidth" | "commit";

interface Binding {
  keys: string[]; // her iki platformda; ilki arayüzde gösterilir
  win?: string[]; // yalnızca Windows/Linux'ta ek kısayollar
  mac?: string[]; // yalnızca macOS'ta ek kısayollar
}

export const SHORTCUTS: Record<CommandId, Binding> = {
  open: { keys: ["mod+o"] },
  save: { keys: ["mod+s"] },
  saveAs: { keys: ["mod+shift+s"] },
  print: { keys: ["mod+p"] },
  closeDoc: { keys: [], mac: ["mod+w"] },
  quit: { keys: [], mac: ["mod+q"] },
  undo: { keys: ["mod+z"] },
  redo: { keys: ["mod+shift+z"], win: ["mod+y"] },
  find: { keys: ["mod+f"] },
  findNext: { keys: [], mac: ["mod+g"] },
  findPrev: { keys: [], mac: ["mod+shift+g"] },
  zoomIn: { keys: ["mod+equal", "mod+plus"] },
  zoomOut: { keys: ["mod+minus"] },
  fitWidth: { keys: ["mod+0"] },
  commit: { keys: ["mod+enter"] },
};

/** Bir komutun verilen platformdaki tüm kısayolları (görüntülenecek olan ilkidir). */
export function bindings(id: CommandId, mac = isMac): string[] {
  const b = SHORTCUTS[id];
  return [...b.keys, ...((mac ? b.mac : b.win) ?? [])];
}

const KEY_NAMES: Record<string, string> = { plus: "+", minus: "-", equal: "=", enter: "Enter", backspace: "Backspace", delete: "Delete" };
const MAC_KEY_NAMES: Record<string, string> = { plus: "+", minus: "−", equal: "=", enter: "↩", backspace: "⌫", delete: "⌦" };

/** "mod+shift+z" → macOS: "⇧⌘Z", Windows: "Ctrl+Shift+Z". */
export function formatShortcut(sc: string, mac = isMac): string {
  const parts = sc.toLowerCase().split("+").filter((p, i, a) => p !== "" || i === a.length - 1);
  const key = parts.pop() ?? "";
  const mods = new Set(parts);
  const label = (mac ? MAC_KEY_NAMES : KEY_NAMES)[key] ?? key.toUpperCase();
  if (mac) return (mods.has("ctrl") ? "⌃" : "") + (mods.has("alt") ? "⌥" : "") + (mods.has("shift") ? "⇧" : "") + (mods.has("mod") ? "⌘" : "") + label;
  return [mods.has("mod") || mods.has("ctrl") ? "Ctrl" : "", mods.has("alt") ? "Alt" : "", mods.has("shift") ? "Shift" : "", label].filter(Boolean).join("+");
}

/** Komutun arayüzde gösterilecek kısayolu ("" = yok). */
export const shortcutLabel = (id: CommandId, mac = isMac): string => {
  const first = bindings(id, mac)[0];
  return first ? formatShortcut(first, mac) : "";
};

export interface KeyLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** Olay bu kısayola uyuyor mu? macOS'ta yalnızca ⌘, Windows'ta yalnızca Ctrl "mod"dur. */
export function matches(e: KeyLike, sc: string, mac = isMac): boolean {
  const parts = sc.toLowerCase().split("+");
  const key = parts[parts.length - 1];
  const want = new Set(parts.slice(0, -1));
  const modDown = mac ? e.metaKey : e.ctrlKey;
  const otherMod = mac ? e.ctrlKey : e.metaKey; // macOS'ta Ctrl, Windows'ta Win tuşu: sayılmaz
  if (want.has("mod") !== modDown || otherMod) return false;
  if (want.has("alt") !== e.altKey) return false;
  const symbol = key === "plus" || key === "equal"; // + / = tuşunda Shift durumu klavye düzenine göre değişir
  if (!symbol && want.has("shift") !== e.shiftKey) return false;
  const k = e.key.toLowerCase();
  const names: Record<string, string[]> = { plus: ["+"], equal: ["=", "+"], minus: ["-", "_"], enter: ["enter"], backspace: ["backspace"], delete: ["delete"] };
  return (names[key] ?? [key]).includes(k);
}

/** Olaya uyan komutu bulur (yoksa null). */
export function commandFor(e: KeyLike, mac = isMac): CommandId | null {
  for (const id of Object.keys(SHORTCUTS) as CommandId[]) if (bindings(id, mac).some((sc) => matches(e, sc, mac))) return id;
  return null;
}
