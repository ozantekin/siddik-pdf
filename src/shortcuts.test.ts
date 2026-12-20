import { describe, expect, it } from "vitest";
import { bindings, commandFor, formatShortcut, matches, shortcutLabel, SHORTCUTS, type CommandId } from "./shortcuts";
import { baseName, normalizePath, pickPdfs, samePath, uniquePaths } from "./platform/platform";

const ev = (key: string, mods: Partial<{ ctrl: boolean; meta: boolean; shift: boolean; alt: boolean }> = {}) => ({ key, ctrlKey: !!mods.ctrl, metaKey: !!mods.meta, shiftKey: !!mods.shift, altKey: !!mods.alt });

describe("kısayol gösterimi", () => {
  it("macOS simgeleri, Windows adları", () => {
    expect(formatShortcut("mod+s", true)).toBe("⌘S");
    expect(formatShortcut("mod+shift+z", true)).toBe("⇧⌘Z");
    expect(formatShortcut("mod+shift+z", false)).toBe("Ctrl+Shift+Z");
    expect(formatShortcut("mod+enter", true)).toBe("⌘↩");
    expect(formatShortcut("mod+enter", false)).toBe("Ctrl+Enter");
    expect(formatShortcut("mod+minus", true)).toBe("⌘−");
    expect(formatShortcut("mod+equal", false)).toBe("Ctrl+=");
  });
  it("her komutun etiketi her iki platformda tutarlı", () => {
    expect(shortcutLabel("save", true)).toBe("⌘S");
    expect(shortcutLabel("save", false)).toBe("Ctrl+S");
    expect(shortcutLabel("redo", true)).toBe("⇧⌘Z");
    expect(shortcutLabel("redo", false)).toBe("Ctrl+Shift+Z");
    expect(shortcutLabel("quit", false)).toBe(""); // Windows'ta Ctrl+Q yok
    expect(shortcutLabel("quit", true)).toBe("⌘Q");
  });
});

describe("kısayol eşleme", () => {
  it("macOS: yalnızca ⌘ tetikler, Ctrl tetiklemez", () => {
    expect(commandFor(ev("s", { meta: true }), true)).toBe("save");
    expect(commandFor(ev("s", { ctrl: true }), true)).toBeNull();
    expect(commandFor(ev("S", { meta: true, shift: true }), true)).toBe("saveAs");
    expect(commandFor(ev("z", { meta: true, shift: true }), true)).toBe("redo");
    expect(commandFor(ev("y", { meta: true }), true)).toBeNull();
    expect(commandFor(ev("g", { meta: true }), true)).toBe("findNext");
    expect(commandFor(ev("g", { meta: true, shift: true }), true)).toBe("findPrev");
    expect(commandFor(ev("w", { meta: true }), true)).toBe("closeDoc");
  });
  it("Windows: yalnızca Ctrl; Ctrl+Y ve Ctrl+Shift+Z ikisi de yineler; ⌘/Win tuşu sayılmaz", () => {
    expect(commandFor(ev("s", { ctrl: true }), false)).toBe("save");
    expect(commandFor(ev("s", { meta: true }), false)).toBeNull();
    expect(commandFor(ev("y", { ctrl: true }), false)).toBe("redo");
    expect(commandFor(ev("Z", { ctrl: true, shift: true }), false)).toBe("redo");
    expect(commandFor(ev("z", { ctrl: true }), false)).toBe("undo");
    expect(commandFor(ev("w", { ctrl: true }), false)).toBeNull(); // Windows'ta Ctrl+W atanmadı
    expect(commandFor(ev("q", { ctrl: true }), false)).toBeNull();
  });
  it("yakınlaştırma: + ve = tuşları Shift'ten bağımsız, - ve 0", () => {
    for (const mac of [true, false]) {
      const m = { [mac ? "meta" : "ctrl"]: true };
      expect(commandFor(ev("=", m), mac)).toBe("zoomIn");
      expect(commandFor(ev("+", { ...m, shift: true }), mac)).toBe("zoomIn");
      expect(commandFor(ev("-", m), mac)).toBe("zoomOut");
      expect(commandFor(ev("0", m), mac)).toBe("fitWidth");
    }
  });
  it("Türkçe Q klavyede AltGr (Ctrl+Alt) komut tetiklemez", () => {
    expect(commandFor(ev("s", { ctrl: true, alt: true }), false)).toBeNull();
    expect(commandFor(ev("s", { meta: true, alt: true }), true)).toBeNull();
  });
  it("aynı tuş iki komuta atanmamış (her platformda)", () => {
    for (const mac of [true, false]) {
      const seen = new Map<string, CommandId>();
      for (const id of Object.keys(SHORTCUTS) as CommandId[])
        for (const sc of bindings(id, mac)) {
          expect(seen.get(sc), `${sc} çakışıyor (${mac ? "mac" : "win"})`).toBeUndefined();
          seen.set(sc, id);
        }
    }
    expect(matches(ev("o", { ctrl: true }), "mod+o", false)).toBe(true);
  });
});

describe("yol yardımcıları (NFC/NFD)", () => {
  const nfc = "Çalışma.pdf";
  const nfd = nfc.normalize("NFD");
  it("NFD ve NFC aynı dosya sayılır, listede tek kalır", () => {
    expect(nfd).not.toBe(nfc);
    expect(normalizePath(nfd)).toBe(nfc);
    expect(samePath(`/a/${nfd}`, `/a/${nfc}`, false)).toBe(true);
    expect(uniquePaths([`/a/${nfd}`, `/a/${nfc}`, "/a/b.pdf"], false)).toEqual([`/a/${nfc}`, "/a/b.pdf"]);
  });
  it("macOS büyük/küçük harfe duyarsız; Windows eşleşmesi de yol büyük/küçük harf farkını yok sayar mı: hayır", () => {
    expect(samePath("/A/Çalışma.PDF", "/a/çalışma.pdf", true)).toBe(true);
    expect(samePath("/A/x.pdf", "/a/x.pdf", false)).toBe(false);
  });
  it("pickPdfs: yalnızca PDF, tekil, NFC", () => {
    expect(pickPdfs(["/x/a.PDF", "/x/b.txt", `/x/${nfd}`, `/x/${nfc}`], false)).toEqual(["/x/a.PDF", `/x/${nfc}`]);
    expect(pickPdfs([])).toEqual([]);
  });
  it("baseName her iki ayırıcıyı çözer", () => {
    expect(baseName("C:\\Belgeler\\Çalışma.pdf")).toBe("Çalışma.pdf");
    expect(baseName("/Users/x/Çalışma.pdf")).toBe("Çalışma.pdf");
  });
});
