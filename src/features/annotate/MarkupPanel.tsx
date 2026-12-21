import { ArrowUpRight, Circle, Highlighter, Minus, MousePointer2, ScanText, Square, Strikethrough, Trash2, Type, Underline } from "lucide-react";
import { useEffect, useState } from "react";
import { FEATURES } from "../../config/features";
import { engine } from "../../engine-instance";
import type { CommentObj, MarkupType, RGB } from "../../pdf-engine/text-model";
import { getSettings, saveSettings } from "../../settings";
import { useStore, type AnnotTool } from "../../store";
import { deleteComment, deleteMarkup, flattenAll, recolorSelected, setCommentText } from "./actions";

const COLORS: { name: string; c: RGB }[] = [
  { name: "Sarı", c: [1, 0.92, 0.2] },
  { name: "Yeşil", c: [0.45, 0.85, 0.4] },
  { name: "Pembe", c: [1, 0.55, 0.75] },
  { name: "Mavi", c: [0.45, 0.75, 1] },
  { name: "Turuncu", c: [1, 0.65, 0.2] },
  { name: "Kırmızı", c: [0.9, 0.1, 0.1] },
  { name: "Siyah", c: [0, 0, 0] },
];
const TEXT_TOOLS: { t: MarkupType; label: string; icon: React.ReactNode }[] = [
  { t: "Highlight", label: "Vurgula", icon: <Highlighter size={16} /> },
  { t: "Underline", label: "Altını çiz", icon: <Underline size={16} /> },
  { t: "StrikeOut", label: "Üstünü çiz", icon: <Strikethrough size={16} /> },
];
const SHAPE_TOOLS: { t: AnnotTool; label: string; icon: React.ReactNode }[] = [
  { t: "Square", label: "Dikdörtgen", icon: <Square size={16} /> },
  { t: "Circle", label: "Elips", icon: <Circle size={16} /> },
  { t: "Line", label: "Çizgi", icon: <Minus size={16} /> },
  { t: "Arrow", label: "Ok", icon: <ArrowUpRight size={16} /> },
  { t: "FreeText", label: "Metin kutusu", icon: <Type size={16} /> },
  { t: "scan", label: "Taranmış metni değiştir", icon: <ScanText size={16} /> },
  { t: "select", label: "Seç / taşı", icon: <MousePointer2 size={16} /> },
];
const TYPE_LABEL: Record<string, string> = {
  Highlight: "Vurgu", Underline: "Altı çizili", StrikeOut: "Üstü çizili", Text: "Not", FreeText: "Metin kutusu", Ink: "Çizim", Square: "Dikdörtgen", Circle: "Elips", Line: "Çizgi/Ok",
};
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;
const fmt = (iso: string) => (iso ? new Date(iso).toLocaleDateString("tr-TR") : "");

/** Yazar adı: ilk kullanımda bir kez sorulur; boş bırakılabilir. */
function AuthorBox() {
  const [asked, setAsked] = useState(getSettings().authorAsked);
  const [name, setName] = useState(getSettings().authorName);
  if (asked) return null;
  const finish = (n: string) => {
    saveSettings({ authorName: n.trim(), authorAsked: true });
    void engine.setAuthor(n.trim());
    setAsked(true);
  };
  return (
    <div className="authorbox" data-testid="authorbox">
      Yorumlarda görünecek adınız (isteğe bağlı):
      <input data-testid="author-input" value={name} placeholder="Örn. Sıddık Yılmaz" onChange={(e) => setName(e.target.value)} />
      <div className="row">
        <button onClick={() => finish(name)}>Tamam</button>
        <button onClick={() => finish("")}>Boş bırak</button>
      </div>
    </div>
  );
}

function CommentsTab() {
  const { version, selection, set } = useStore();
  const [all, setAll] = useState<CommentObj[]>([]);
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    let dead = false;
    void engine.listComments().then((c) => !dead && setAll(c));
    return () => {
      dead = true;
    };
  }, [version]);
  const shown = all.filter((c) => (!filter || c.type === filter) && (!q || `${c.contents} ${c.author}`.toLowerCase().includes(q.toLowerCase())));
  const types = [...new Set(all.map((c) => c.type))];
  return (
    <>
      <div className="row">
        <select value={filter} data-testid="cm-filter" onChange={(e) => setFilter(e.target.value)}>
          <option value="">Tümü ({all.length})</option>
          {types.map((t) => <option key={t} value={t}>{TYPE_LABEL[t] ?? t}</option>)}
        </select>
        <input placeholder="Ara…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {shown.length === 0 && <p className="hint">Henüz işaretleme yok.</p>}
      <ul className="clist" data-testid="cm-list">
        {shown.map((c) => (
          <li
            key={`${c.page}-${c.index}`}
            data-testid="cm-item"
            className={selection?.kind === "markup" && selection.page === c.page && selection.index === c.index ? "sel" : ""}
            onClick={() => set({ selection: { kind: "markup", page: c.page, index: c.index }, scrollTo: { page: c.page, y: c.rect[1], n: Date.now() } })}
          >
            <b>{TYPE_LABEL[c.type] ?? c.type}</b>
            <button title="Sil" onClick={(e) => { e.stopPropagation(); void deleteComment(c.page, c.index); }}><Trash2 size={13} /></button>
            <span className="meta">Sayfa {c.page + 1}{c.author ? ` · ${c.author}` : ""}{c.date ? ` · ${fmt(c.date)}` : ""}</span>
            {c.contents && <span className="txt">{c.contents}</span>}
          </li>
        ))}
      </ul>
    </>
  );
}

export function MarkupPanel() {
  const { markupType, markupColor, annotTool, shapeFill, shapeWidth, selection, commentsTab, version, set } = useStore();
  const [sel, setSel] = useState<CommentObj | null>(null);
  useEffect(() => {
    let dead = false;
    if (selection?.kind !== "markup") return void setSel(null);
    void engine.listPageComments(selection.page).then((l) => !dead && setSel(l.find((c) => c.index === selection.index) ?? null));
    return () => {
      dead = true;
    };
  }, [selection, version]);
  const v2 = FEATURES.annotationsV2;
  const pickColor = (c: RGB) => {
    set({ markupColor: c });
    if (sel) void recolorSelected(c);
  };
  return (
    <>
      <h3>İşaretle</h3>
      {v2 && (
        <div className="ptabs">
          <button className={!commentsTab ? "on" : ""} data-testid="tab-tools" onClick={() => set({ commentsTab: false })}>Araçlar</button>
          <button className={commentsTab ? "on" : ""} data-testid="tab-comments" onClick={() => set({ commentsTab: true })}>Yorumlar</button>
        </div>
      )}
      {v2 && commentsTab ? (
        <>
          <AuthorBox />
          <CommentsTab />
          <button data-testid="flatten" onClick={() => { if (window.confirm("İşaretlemeler sayfaya işlenecek ve artık düzenlenemeyecek. Devam edilsin mi? (Geri alabilirsiniz.)")) void flattenAll(); }}>Kalıcı hale getir</button>
        </>
      ) : (
        <>
          <AuthorBox />
          <div className="row">
            {TEXT_TOOLS.map((x) => (
              <button key={x.t} title={x.label} className={annotTool === "text" && markupType === x.t ? "on" : ""} data-testid={`mt-${x.t}`} onClick={() => set({ markupType: x.t, annotTool: "text" })}>{x.icon}</button>
            ))}
          </div>
          {v2 && (
            <div className="annot-tools">
              {SHAPE_TOOLS.map((x) => (
                <button key={x.t} title={x.label} className={annotTool === x.t ? "on" : ""} data-testid={`at-${x.t}`} onClick={() => set({ annotTool: x.t })}>{x.icon}<span>{x.label}</span></button>
              ))}
            </div>
          )}
          <div className="swatches">
            {COLORS.map((x) => (
              <button key={x.name} title={x.name} data-testid={`mc-${x.name}`} className={"sw" + (css(markupColor) === css(x.c) ? " on" : "")} style={{ background: css(x.c) }} onClick={() => pickColor(x.c)} />
            ))}
          </div>
          {v2 && ["Square", "Circle", "Line", "Arrow"].includes(annotTool) && (
            <div className="row">
              <label>Kalınlık <select data-testid="shape-width" value={shapeWidth} onChange={(e) => set({ shapeWidth: +e.target.value })}>{[1, 2, 3, 5, 8].map((w) => <option key={w}>{w}</option>)}</select></label>
              {(annotTool === "Square" || annotTool === "Circle") && <label className="chk"><input type="checkbox" checked={shapeFill} onChange={(e) => set({ shapeFill: e.target.checked })} /> Dolgu</label>}
            </div>
          )}
          {v2 && sel && (sel.type === "Text" || sel.type === "FreeText") && (
            <textarea data-testid="sel-text" key={`${sel.page}-${sel.index}`} defaultValue={sel.contents} placeholder="Metin" onBlur={(e) => e.target.value !== sel.contents && void setCommentText(sel.page, sel.index, e.target.value)} />
          )}
          <button disabled={selection?.kind !== "markup"} data-testid="del-markup" onClick={() => void deleteMarkup()}><Trash2 size={15} /> Seçili işareti sil</button>
          <p className="hint">{annotTool === "text" ? "Metnin üzerinden sürükleyerek işaretleyin." : annotTool === "scan" ? "Taranmış sayfada değiştirmek istediğiniz kelime veya satırı sürükleyerek seçin, yeni metni yazın (Ctrl+Enter). Seçilen yer arka plan renginde örtülür." : annotTool === "select" ? "Bir işarete tıklayıp seçin; sürükleyerek taşıyın." : "Sayfada sürükleyerek çizin."} Seçili işareti Delete ile silebilirsiniz.</p>
        </>
      )}
    </>
  );
}
