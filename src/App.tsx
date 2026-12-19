import { useEffect, useState } from "react";
import { FilePlus2, FolderOpen, Redo2, Save, Search, Type, Undo2, ZoomIn, ZoomOut, Eye, TextCursorInput } from "lucide-react";
import { t } from "./i18n";
import { useStore } from "./store";
import { Viewer } from "./features/viewer/Viewer";
import { Thumbs } from "./features/viewer/Thumbs";
import { FormatPanel } from "./features/edit-text/FormatPanel";
import { cancelEdit, commitEdit } from "./features/edit-text/actions";
import { confirmDiscard, loadFile, openDialog, openLaunchFile, openRecent, redo, runSearch, saveFile, startAutosave, stepHit, undo } from "./file-ops";
import { loadRecent } from "./platform/fs";
import "./app.css";

const isMac = navigator.platform.toLowerCase().includes("mac");
const MOD = isMac ? "⌘" : "Ctrl+";

function fit(kind: "width" | "page") {
  const { sizes, currentPage, set } = useStore.getState();
  const el = document.getElementById("viewer");
  const s = sizes[currentPage];
  if (!el || !s) return;
  const w = (el.clientWidth - 32) / s.width;
  set({ zoom: kind === "width" ? w : Math.min(w, (el.clientHeight - 24) / s.height) });
}
const zoomBy = (f: number) => useStore.getState().set({ zoom: Math.min(5, Math.max(0.2, useStore.getState().zoom * f)) });

const recentItems = (): [string, string, () => void][] => {
  const list = loadRecent();
  return list.length ? list.map((p) => [p.split(/[\\/]/).pop() ?? p, "", () => void openRecent(p)]) : [[t("noRecent"), "", () => {}]];
};

function Menu({ label, items }: { label: string; items: ([string, string, () => void] | "-")[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="menu" onMouseLeave={() => setOpen(false)}>
      <button onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <div className="menu-pop" onClick={() => setOpen(false)}>
          {items.map((it, i) => it === "-" ? <hr key={i} /> : (
            <button key={i} onClick={it[2]}><span>{it[0]}</span><kbd>{it[1]}</kbd></button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const s = useStore();
  const { set } = s;

  useEffect(() => {
    startAutosave();
    void openLaunchFile();
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      const run = (f: () => void) => { e.preventDefault(); f(); };
      if (k === "o") run(() => void openDialog());
      else if (k === "s") run(() => void saveFile(e.shiftKey));
      else if (k === "z") run(() => void (e.shiftKey ? redo() : undo()));
      else if (k === "y") run(() => void redo());
      else if (k === "f") run(() => set({ searchOpen: true }));
      else if (k === "=" || k === "+") run(() => zoomBy(1.2));
      else if (k === "-") run(() => zoomBy(1 / 1.2));
      else if (k === "0") run(() => fit("width"));
    };
    const onUnload = (e: BeforeUnloadEvent) => { if (useStore.getState().dirty) e.preventDefault(); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onUnload); };
  }, [set]);

  const setMode = async (mode: "view" | "edit-text" | "add-text") => {
    await commitEdit();
    set({ mode, notice: null });
    if (mode !== "view") {
      const info = await (await import("./engine-instance")).engine.pageInfo(useStore.getState().currentPage);
      if (!info.hasText && mode === "edit-text") set({ notice: { kind: "warn", text: t("scanned") } });
    }
  };
  const goto = (p: number) => set({ scrollTo: { page: Math.max(0, Math.min(s.sizes.length - 1, p)), n: Date.now() } });
  const ModeBtn = ({ m, icon, label }: { m: "view" | "edit-text" | "add-text"; icon: React.ReactNode; label: string }) => (
    <button className={s.mode === m ? "on" : ""} onClick={() => void setMode(m)} disabled={!s.fileName}>{icon}{label}</button>
  );

  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={async (e) => {
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f && f.name.toLowerCase().endsWith(".pdf") && confirmDiscard()) await loadFile({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
      }}
    >
      <header>
        <div className="menubar">
          <strong>{t("app")}</strong>
          <Menu label={t("menu.file")} items={[[t("open"), MOD + "O", () => void openDialog()], [t("save"), MOD + "S", () => void saveFile()], [t("saveAs"), "⇧" + MOD + "S", () => void saveFile(true)], "-", ...recentItems()]} />
          <Menu label={t("menu.edit")} items={[[t("undo"), MOD + "Z", () => void undo()], [t("redo"), MOD + "Y", () => void redo()], "-", [t("find"), MOD + "F", () => set({ searchOpen: true })]]} />
          <Menu label={t("menu.view")} items={[[t("zoomIn"), MOD + "+", () => zoomBy(1.2)], [t("zoomOut"), MOD + "-", () => zoomBy(1 / 1.2)], [t("fitWidth"), MOD + "0", () => fit("width")], [t("fitPage"), "", () => fit("page")], "-", [t("nextPage"), "PgDn", () => goto(s.currentPage + 1)], [t("prevPage"), "PgUp", () => goto(s.currentPage - 1)]]} />
          <span className="title">{s.fileName}{s.dirty ? " •" : ""}</span>
        </div>
        <div className="toolbar">
          <button onClick={() => void openDialog()} title={t("open")}><FolderOpen size={16} />{t("open")}</button>
          <button onClick={() => void saveFile()} disabled={!s.fileName} title={t("save")}><Save size={16} />{t("save")}</button>
          <span className="sep" />
          <button onClick={() => void undo()} disabled={!s.canUndo} title={t("undo")}><Undo2 size={16} /></button>
          <button onClick={() => void redo()} disabled={!s.canRedo} title={t("redo")}><Redo2 size={16} /></button>
          <span className="sep" />
          <ModeBtn m="view" icon={<Eye size={16} />} label={t("mode.view")} />
          <ModeBtn m="edit-text" icon={<TextCursorInput size={16} />} label={t("mode.editText")} />
          <ModeBtn m="add-text" icon={<Type size={16} />} label={t("mode.addText")} />
          <span className="sep" />
          <button onClick={() => zoomBy(1 / 1.2)} title={t("zoomOut")}><ZoomOut size={16} /></button>
          <span className="zoom">{Math.round(s.zoom * 100)}%</span>
          <button onClick={() => zoomBy(1.2)} title={t("zoomIn")}><ZoomIn size={16} /></button>
          <button onClick={() => fit("width")}>{t("fitWidth")}</button>
          <span className="sep" />
          <input className="pg" type="number" min={1} max={s.sizes.length || 1} value={s.sizes.length ? s.currentPage + 1 : ""} onChange={(e) => goto(+e.target.value - 1)} disabled={!s.fileName} />
          <span>{t("of")} {s.sizes.length}</span>
          <button onClick={() => set({ searchOpen: !s.searchOpen })} disabled={!s.fileName} title={t("find")}><Search size={16} /></button>
        </div>
        {s.searchOpen && <SearchBar />}
      </header>
      <div className="body">
        {s.fileName ? <Thumbs /> : null}
        {s.fileName ? <Viewer /> : <div className="empty"><FilePlus2 size={48} /><p>{t("empty")}</p></div>}
        <FormatPanel />
      </div>
    </div>
  );
}

function SearchBar() {
  const { hits, hitIndex, set } = useStore();
  const [q, setQ] = useState("");
  const total = hits.reduce((n, h) => n + h.rects.length, 0);
  return (
    <div className="searchbar">
      <input autoFocus placeholder={t("searchPlaceholder")} value={q} onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter") { if (hits.length && e.currentTarget.dataset.q === q) stepHit(e.shiftKey ? -1 : 1); else { e.currentTarget.dataset.q = q; void runSearch(q); } } if (e.key === "Escape") { set({ searchOpen: false, hits: [] }); } }} />
      <span>{hits.length ? `${hitIndex + 1}/${hits.length} sayfa · ${total} eşleşme` : ""}</span>
      <button onClick={() => stepHit(-1)}>‹</button><button onClick={() => stepHit(1)}>›</button>
    </div>
  );
}

export { cancelEdit };
