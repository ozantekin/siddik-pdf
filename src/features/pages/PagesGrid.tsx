import { useEffect, useRef, useState } from "react";
import { Copy, FilePlus2, FilePlus, Files, RotateCcw, RotateCw, Scissors, Trash2 } from "lucide-react";
import { engine } from "../../engine-instance";
import { useStore } from "../../store";
import { deletePages, duplicatePages, extractToFile, insertBlank, insertFromPdf, parseRange, splitToFiles, reorderPages, rotatePages } from "./ops";

function Card({ index, w, h, selected, over, onClick, onDragStart, onDragOver, onDrop }: {
  index: number; w: number; h: number; selected: boolean; over: boolean;
  onClick: (e: React.MouseEvent) => void; onDragStart: (e: React.DragEvent) => void; onDragOver: (e: React.DragEvent) => void; onDrop: (e: React.DragEvent) => void;
}) {
  const version = useStore((s) => s.version);
  const ref = useRef<HTMLDivElement>(null);
  const [vis, setVis] = useState(false);
  const [url, setUrl] = useState<string>();
  const tw = 130;
  const th = Math.min(190, (h / w) * tw);
  const scale = Math.min(tw / w, th / h);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVis(e.isIntersecting), { rootMargin: "400px" });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, []);
  useEffect(() => {
    if (!vis) return;
    let dead = false;
    void engine.renderPage(index, scale * 1.5).then((png) => {
      if (dead) return;
      const u = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
      setUrl((o) => { if (o) URL.revokeObjectURL(o); return u; });
    });
    return () => { dead = true; };
  }, [vis, version, index, scale]);
  return (
    <div ref={ref} data-testid="pcard" className={"pcard" + (selected ? " sel" : "") + (over ? " over" : "")} draggable onClick={onClick} onDragStart={onDragStart} onDragOver={onDragOver} onDrop={onDrop}>
      <div className="pth" style={{ width: tw, height: th }}>{url && <img src={url} style={{ maxWidth: "100%", maxHeight: "100%" }} alt="" draggable={false} />}</div>
      <span>{index + 1}</span>
    </div>
  );
}

export function PagesGrid() {
  const sizes = useStore((s) => s.sizes);
  const [sel, setSel] = useState<number[]>([]);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [range, setRange] = useState("");
  const [splitN, setSplitN] = useState("");
  const last = useRef(0);
  useEffect(() => setSel((s) => s.filter((i) => i < sizes.length)), [sizes.length]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && tag !== "INPUT") { e.preventDefault(); setSel(Array.from({ length: sizes.length }, (_, i) => i)); }
      if (e.key === "Escape") setSel([]);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [sizes.length]);

  const click = (i: number, e: React.MouseEvent) => {
    if (e.shiftKey) {
      const [a, b] = [Math.min(last.current, i), Math.max(last.current, i)];
      setSel(Array.from({ length: b - a + 1 }, (_, k) => a + k));
    } else if (e.metaKey || e.ctrlKey) setSel((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
    else setSel([i]);
    last.current = i;
  };
  const sorted = [...sel].sort((a, b) => a - b);
  const after = sorted.length ? sorted[sorted.length - 1] + 1 : sizes.length;
  const none = sorted.length === 0;

  const drop = (target: number) => {
    setOverIdx(null);
    if (!sorted.length) return;
    const rest = Array.from({ length: sizes.length }, (_, i) => i).filter((i) => !sorted.includes(i));
    const before = rest.filter((i) => i < target).length;
    const order = [...rest.slice(0, before), ...sorted, ...rest.slice(before)];
    if (order.every((v, i) => v === i)) return;
    void reorderPages(order).then(() => setSel(sorted.map((_, k) => before + k)));
  };

  return (
    <div className="pcol">
      <div className="ptools">
        <button disabled={none} onClick={() => void rotatePages(sorted, -90)}><RotateCcw size={15} />Sola</button>
        <button disabled={none} onClick={() => void rotatePages(sorted, 90)}><RotateCw size={15} />Sağa</button>
        <button disabled={none || sorted.length >= sizes.length} onClick={() => void deletePages(sorted).then(() => setSel([]))}><Trash2 size={15} />Sil</button>
        <button disabled={none} onClick={() => void duplicatePages(sorted).then(() => setSel(sorted.map((_, k) => sorted[sorted.length - 1] + 1 + k)))}><Copy size={15} />Çoğalt</button>
        <span className="sep" />
        <button onClick={() => void insertBlank(after)}><FilePlus size={15} />Boş sayfa ekle</button>
        <button onClick={() => void insertFromPdf(after)}><FilePlus2 size={15} />PDF'ten sayfa ekle</button>
        <button onClick={() => void insertFromPdf(sizes.length)}><Files size={15} />Birleştir (sona ekle)</button>
        <button data-testid="merge-open" onClick={() => useStore.getState().set({ mergeDialog: true })}><Files size={15} />PDF'leri Birleştir…</button>
        <input data-testid="split-n" type="number" min={1} max={sizes.length} placeholder="N" style={{ width: 52 }} value={splitN} onChange={(e) => setSplitN(e.target.value)} />
        <button disabled={!(+splitN >= 1)} data-testid="split-go" onClick={() => void splitToFiles(+splitN)}><Scissors size={15} />Her N sayfada böl</button>
        <span className="sep" />
        <button disabled={none} onClick={() => void extractToFile(sorted)}><Scissors size={15} />Seçileni ayıkla</button>
        <input placeholder="Aralık: 1-3,5" value={range} onChange={(e) => setRange(e.target.value)} />
        <button disabled={!parseRange(range, sizes.length)} onClick={() => void extractToFile(parseRange(range, sizes.length)!)}>Aralığı ayıkla</button>
        <span style={{ marginLeft: "auto", color: "#666" }}>{sel.length} / {sizes.length} seçili · sürükleyerek sıralayın</span>
      </div>
      <div className="pgrid" onClick={(e) => e.target === e.currentTarget && setSel([])}>
        {sizes.map((s, i) => (
          <Card key={i} index={i} w={s.width} h={s.height} selected={sel.includes(i)} over={overIdx === i}
            onClick={(e) => click(i, e)}
            onDragStart={(e) => { if (!sel.includes(i)) setSel([i]); e.dataTransfer.setData("text/plain", String(i)); }}
            onDragOver={(e) => { e.preventDefault(); setOverIdx(i); }}
            onDrop={(e) => { e.preventDefault(); drop(i); }} />
        ))}
      </div>
    </div>
  );
}
