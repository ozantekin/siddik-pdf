import { useEffect, useState } from "react";
import { ScanText, Pencil, StickyNote, Minimize2, Lock, Stamp, FormInput, FolderOpen, Highlighter, PenLine, Image as ImageIcon, LayoutGrid, Redo2, Save, Search, Type, Undo2, ZoomIn, ZoomOut, Eye, TextCursorInput } from "lucide-react";
import { t } from "./i18n";
import { useStore, type Mode } from "./store";
import { Viewer } from "./features/viewer/Viewer";
import { Thumbs } from "./features/viewer/Thumbs";
import { OpenPasswordDialog, ProtectDialog } from "./features/password/PasswordDialogs";
import { OcrDialog } from "./features/ocr/OcrDialog";
import { CompressDialog } from "./features/compress/CompressDialog";
import { StampDialog } from "./features/stamp/StampDialog";
import { SignatureDialog } from "./features/signature/SignatureDialog";
import { deleteMarkup } from "./features/annotate/actions";
import { PagesGrid } from "./features/pages/PagesGrid";
import { addImageData, addImageFromDialog, deleteSelected, nudgeSelected, nudgeText } from "./features/edit-image/actions";
import { FormatPanel } from "./features/edit-text/FormatPanel";
import { cancelEdit } from "./features/edit-text/actions";
import { confirmDiscard, openDialog, openRecent, startOpenFiles, redo, runSearch, saveFile, startAutosave, handleCrash, stepHit, undo } from "./file-ops";
import { loadRecent } from "./platform/fs";
import { installCloseGuard } from "./platform/window";
import { baseName } from "./platform/platform";
import { commandFor, shortcutLabel, type CommandId } from "./shortcuts";
import { fit, runCommand, setMode as setModeCmd, zoomBy } from "./commands";
import { blockBrowserZoom, watchPixelRatio } from "./features/viewer/pinch";
import { UpdateBanner } from "./features/about/UpdateBanner";
import { startUpdater } from "./updater";
import { logWarn } from "./diagnostics/logger";
import { AboutDialog, SettingsDialog, appVersion, isPre } from "./features/about/AboutDialog";
import { ReportDialog, CrashBanner } from "./features/report/ReportDialog";
import { onEngineCrash } from "./engine-instance";
import { installNativeBridge } from "./native-bridge";
import { hasNativeMenu } from "./platform/platform";
import { MergeDialog } from "./features/pages/MergeDialog";
import { PrintDialog } from "./features/print/PrintDialog";
import { Tour, Welcome, tourSeen } from "./features/welcome/Welcome";
import "./app.css";

const K = (id: CommandId) => shortcutLabel(id);

const recentItems = (): [string, string, () => void][] => {
  const list = loadRecent();
  return list.length ? list.map((p) => [baseName(p), "", () => void openRecent(p)]) : [[t("noRecent"), "", () => {}]];
};

function Menu({ label, items }: { label: string; items: ([string, string, () => void] | "-")[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="menu" onMouseLeave={() => setOpen(false)}>
      <button onClick={() => setOpen(!open)}>{label}</button>
      {open && (
        <div className="menu-pop" onClick={() => setOpen(false)}>
          {items.map((it, i) => it === "-" ? <hr key={i} /> : (
            <button key={i} onClick={it[2]} title={it[0]}><span>{it[0]}</span><kbd>{it[1]}</kbd></button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const s = useStore();
  const { set } = s;

  const [pre, setPre] = useState(false);
  useEffect(() => { void appVersion().then((v) => setPre(isPre(v))).catch(() => {}); }, []);
  useEffect(() => { if (!tourSeen()) set({ tourOpen: true }); }, [set]);

  useEffect(() => {
    // Panodan görsel yapıştır (Ctrl/⌘+V): metin alanındayken karışmaz.
    const onPaste = (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || (e.target as HTMLElement | null)?.isContentEditable) return;
      const f = [...(e.clipboardData?.files ?? [])].find((x) => /^image\/(png|jpe?g)$/.test(x.type));
      if (!f) return;
      e.preventDefault();
      void f.arrayBuffer().then((b) => addImageData(new Uint8Array(b)));
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, []);

  useEffect(() => {
    startAutosave();
    onEngineCrash((e) => void handleCrash(e, true));
    const onErr = (e: ErrorEvent) => void handleCrash(e.error ?? e.message, false);
    const onRej = (e: PromiseRejectionEvent) => void handleCrash(e.reason, false);
    window.addEventListener("error", onErr);
    window.addEventListener("unhandledrejection", onRej);
    const offUpdater = startUpdater();
    const onCsp = (e: SecurityPolicyViolationEvent) => logWarn("csp_ihlali", { kural: e.violatedDirective, adres: e.blockedURI.slice(0, 80) });
    document.addEventListener("securitypolicyviolation", onCsp);
    const offZoom = blockBrowserZoom();
    const offDpr = watchPixelRatio(() => useStore.getState().set({ version: useStore.getState().version + 1 }));
    let offOpen = () => {}, offClose = () => {}, offNative = () => {}, dead = false;
    void startOpenFiles().then((f) => { if (dead) f(); else offOpen = f; });
    void installNativeBridge().then((f) => { if (dead) f(); else offNative = f; });
    void installCloseGuard(() => useStore.getState().dirty, confirmDiscard).then((f) => { if (dead) f(); else offClose = f; });
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "TEXTAREA" || tag === "INPUT" || tag === "SELECT";
      const st = useStore.getState();
      if (e.key === "Escape" && st.mode === "place-signature") { set({ mode: "view", pendingSignature: null, notice: null }); return; }
      if (!typing && st.selection?.kind === "markup" && st.mode === "markup" && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); void deleteMarkup(); return; }
      if (!typing && st.selection && st.selection.kind !== "markup" && !st.editing && st.mode === "edit-text") {
        const step = e.shiftKey ? 10 : 1;
        const arrows: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
        if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); void deleteSelected(); return; }
        if (arrows[e.key]) { e.preventDefault(); const [dx, dy] = arrows[e.key]; void (st.selection.kind === "image" ? nudgeSelected(dx, dy) : nudgeText(dx, dy)); return; }
      }
      const cmd = commandFor(e);
      if (!cmd || cmd === "commit") return;
      e.preventDefault();
      void runCommand(cmd, "key");
    };
    window.addEventListener("keydown", onKey);
    return () => { dead = true; offOpen(); offClose(); offNative(); offZoom(); offDpr(); offUpdater(); document.removeEventListener("securitypolicyviolation", onCsp); window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onRej); window.removeEventListener("keydown", onKey); };
  }, [set]);

  const setMode = setModeCmd;
  const goto = (p: number) => set({ scrollTo: { page: Math.max(0, Math.min(s.sizes.length - 1, p)), n: Date.now() } });
  const ModeBtn = ({ m, icon, label }: { m: Mode; icon: React.ReactNode; label: string }) => (
    <button className={s.mode === m ? "on" : ""} onClick={() => void setMode(m)} disabled={!s.fileName || (s.readOnly && m !== "view")}>{icon}{label}</button>
  );

  return (
    <div
      className="app"
      onDragOver={(e) => e.preventDefault()}
      onDrop={async (e) => {
        // Tarayıcı modu (geliştirme/test). Tauri'de sürükle-bırak platform/fs.tauri.ts içindeki olaydan gelir.
        e.preventDefault();
        const f = e.dataTransfer.files[0];
        if (f && /^image\/(png|jpe?g)$/.test(f.type) && useStore.getState().fileName) return void addImageData(new Uint8Array(await f.arrayBuffer()));
        if (f && /\.pdf$/i.test(f.name) && (await confirmDiscard())) await (await import("./file-ops")).loadFile({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
      }}
    >
      <SignatureDialog />
      <StampDialog />
      <CompressDialog />
      <OcrDialog />
      <OpenPasswordDialog />
      <ProtectDialog />
      <ReportDialog />
      <Tour />
      <MergeDialog />
      <PrintDialog />
      <AboutDialog />
      <SettingsDialog />
      <CrashBanner />
      <UpdateBanner />
      <header>
        <div className="menubar" style={hasNativeMenu() ? { display: "none" } : undefined}>
          <strong>{t("app")}</strong>{pre && <span className="betabadge" data-testid="beta-badge" title="Bu bir test sürümüdür">TEST</span>}
          <Menu label={t("menu.file")} items={[[t("open"), K("open"), () => void openDialog()], [t("save"), K("save"), () => void saveFile()], [t("saveAs"), K("saveAs"), () => void saveFile(true)], ["Yazdır…", K("print"), () => void runCommand("print", "menu")], ["PDF'leri Birleştir…", "", () => set({ mergeDialog: true })], "-", ...recentItems(), "-", ["Ayarlar…", "", () => set({ settingsDialog: true })]]} />
          <Menu label={t("menu.edit")} items={[[t("undo"), K("undo"), () => void undo()], [t("redo"), K("redo"), () => void redo()], "-", [t("find"), K("find"), () => set({ searchOpen: true })]]} />
          <Menu label={t("menu.view")} items={[[t("zoomIn"), K("zoomIn"), () => zoomBy(1.2)], [t("zoomOut"), K("zoomOut"), () => zoomBy(1 / 1.2)], [t("fitWidth"), K("fitWidth"), () => fit("width")], [t("fitPage"), "", () => fit("page")], "-", [t("nextPage"), "PgDn", () => goto(s.currentPage + 1)], [t("prevPage"), "PgUp", () => goto(s.currentPage - 1)]]} />
          <Menu label={t("menu.help")} items={[["Güncellemeleri Denetle…", "", () => void runCommand("checkUpdate", "menu")], ["Tanıtımı Tekrar Göster", "", () => set({ tourOpen: true })], ["Tekin PDF Hakkında", "", () => set({ aboutDialog: true })], "-", [t("reportProblem"), "", () => set({ reportDialog: true })], [t("openLogs"), "", () => void runCommand("openLogs", "menu")]]} />
          <span className="title" data-testid="doc-title" title={s.path ?? s.fileName ?? ""}>{s.fileName}{s.dirty ? " •" : ""}</span>
        </div>
        <div className="toolbar">
          <button onClick={() => void openDialog()} title={t("open")}><FolderOpen size={16} />{t("open")}</button>
          <button className={s.dirty ? "unsaved" : ""} data-testid="savebtn" onClick={() => void saveFile()} disabled={!s.fileName || s.readOnly} title={s.dirty ? "Kaydedilmemiş değişiklik var" : t("save")}><Save size={16} />{t("save")}</button>
          <span className="sep" />
          <button onClick={() => void undo()} disabled={!s.canUndo} title={t("undo")}><Undo2 size={16} /></button>
          <button onClick={() => void redo()} disabled={!s.canRedo} title={t("redo")}><Redo2 size={16} /></button>
          <span className="sep" />
          <ModeBtn m="view" icon={<Eye size={16} />} label={t("mode.view")} />
          <ModeBtn m="edit-text" icon={<TextCursorInput size={16} />} label={t("mode.editText")} />
          <ModeBtn m="add-text" icon={<Type size={16} />} label={t("mode.addText")} />
          <button onClick={() => void addImageFromDialog()} disabled={!s.fileName || s.readOnly}><ImageIcon size={16} />{t("mode.addImage")}</button>
          <ModeBtn m="form" icon={<FormInput size={16} />} label={t("mode.form")} />
          <ModeBtn m="draw" icon={<Pencil size={16} />} label={t("mode.draw")} />
          <ModeBtn m="note" icon={<StickyNote size={16} />} label={t("mode.note")} />
          <ModeBtn m="markup" icon={<Highlighter size={16} />} label={t("mode.markup")} />
          <button onClick={() => set({ signatureDialog: true })} disabled={!s.fileName || s.readOnly} data-testid="signbtn"><PenLine size={16} />{t("mode.sign")}</button>
          <button onClick={() => set({ stampDialog: true })} disabled={!s.fileName || s.readOnly} data-testid="stampbtn"><Stamp size={16} />Filigran / Sayfa No</button>
          <button onClick={() => set({ protectDialog: true })} disabled={!s.fileName} data-testid="protectbtn"><Lock size={16} />Parola{s.protectedDoc ? " ✓" : ""}</button>
          <button onClick={() => set({ compressDialog: true })} disabled={!s.fileName || s.readOnly} data-testid="compressbtn"><Minimize2 size={16} />Sıkıştır</button>
          <button onClick={() => set({ ocrDialog: true })} disabled={!s.fileName || s.readOnly} data-testid="ocrbtn"><ScanText size={16} />OCR</button>
          <ModeBtn m="pages" icon={<LayoutGrid size={16} />} label={t("mode.pages")} />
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
        <InfoStrip />
      </header>
      <div className="body">
        {s.fileName && s.sidebar && s.mode !== "pages" ? <Thumbs /> : null}
        {s.fileName && s.mode === "pages" ? <PagesGrid /> : s.fileName ? <Viewer /> : <Welcome />}
        <FormatPanel />
      </div>
    </div>
  );
}

function InfoStrip() {
  const { fileName, repaired, readOnly, set } = useStore();
  if (!fileName || (!repaired && !readOnly)) return null;
  return (
    <div className="infostrip" role="status" data-testid="infostrip">
      <span>
        {readOnly
          ? "Bu belgenin sahibi düzenlemeye izin vermiyor. Belgeyi görüntüleyebilir ve yazdırabilirsiniz (izin varsa)."
          : "Bu dosya hasarlıydı ve onarılarak açıldı. Kaydettiğinizde onarılmış hali kaydedilir."}
      </span>
      {!readOnly && <button onClick={() => set({ repaired: false })} title="Kapat">×</button>}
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
