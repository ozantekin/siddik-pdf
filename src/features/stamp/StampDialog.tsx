import { useState } from "react";
import { X } from "lucide-react";
import { engine } from "../../engine-instance";
import type { NumberPosition, RGB } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";
import { parseRange } from "../pages/ops";

const COLORS: { name: string; c: RGB }[] = [
  { name: "Gri", c: [0.5, 0.5, 0.5] },
  { name: "Kırmızı", c: [0.85, 0.1, 0.1] },
  { name: "Mavi", c: [0.1, 0.3, 0.8] },
  { name: "Siyah", c: [0, 0, 0] },
];
const POS: { v: NumberPosition; l: string }[] = [
  { v: "bottom-center", l: "Alt orta" },
  { v: "bottom-right", l: "Alt sağ" },
  { v: "bottom-left", l: "Alt sol" },
  { v: "top-center", l: "Üst orta" },
  { v: "top-right", l: "Üst sağ" },
  { v: "top-left", l: "Üst sol" },
];

export function StampDialog() {
  const { stampDialog, sizes, set } = useStore();
  const [tab, setTab] = useState<"wm" | "pn">("wm");
  const [range, setRange] = useState("");
  const [text, setText] = useState("GİZLİ");
  const [wsize, setWsize] = useState(80);
  const [opacity, setOpacity] = useState(25);
  const [angle, setAngle] = useState(45);
  const [color, setColor] = useState(0);
  const [format, setFormat] = useState("{n} / {N}");
  const [pos, setPos] = useState<NumberPosition>("bottom-center");
  const [psize, setPsize] = useState(10);
  const [start, setStart] = useState(1);
  const [skipFirst, setSkipFirst] = useState(false);
  const [err, setErr] = useState("");
  if (!stampDialog) return null;
  const close = () => set({ stampDialog: false });

  const apply = async () => {
    const pages = range.trim() ? parseRange(range, sizes.length) : sizes.map((_, i) => i);
    if (!pages) return setErr(`Sayfa aralığı geçersiz. Örnek: 1-3,5 (en fazla ${sizes.length})`);
    try {
      if (tab === "wm") {
        if (!text.trim()) return setErr("Filigran metni boş olamaz.");
        await engine.addWatermark(pages, { text, size: wsize, color: COLORS[color].c, opacity: opacity / 100, angle });
      } else {
        if (!format.includes("{n}")) return setErr("Biçimde {n} (sayfa numarası) bulunmalı.");
        await engine.addPageNumbers(pages, { format, position: pos, size: psize, start, skipFirst, color: [0, 0, 0] });
      }
      set({ stampDialog: false, version: useStore.getState().version + 1, notice: null });
      await refreshHistory();
    } catch (e) {
      console.error(e);
      setErr("İşlem başarısız oldu. Belge değişmedi.");
    }
  };

  return (
    <div className="modal" onClick={close}>
      <div className="dlg" role="dialog" aria-label="Filigran ve sayfa numarası" onClick={(e) => e.stopPropagation()}>
        <div className="dhead"><h3>Filigran / Sayfa Numarası</h3><button onClick={close} title="Kapat"><X size={16} /></button></div>
        <div className="row" style={{ margin: "8px 0" }}>
          <button className={tab === "wm" ? "on" : ""} data-testid="tab-wm" onClick={() => { setTab("wm"); setErr(""); }}>Filigran</button>
          <button className={tab === "pn" ? "on" : ""} data-testid="tab-pn" onClick={() => { setTab("pn"); setErr(""); }}>Sayfa numarası</button>
        </div>
        <div className="form">
          {tab === "wm" ? (
            <>
              <label>Metin <input data-testid="wm-text" value={text} onChange={(e) => setText(e.target.value)} /></label>
              <label>Boyut <input type="number" min={10} max={300} value={wsize} onChange={(e) => setWsize(+e.target.value)} /></label>
              <label>Açı (derece) <input type="number" min={-90} max={90} value={angle} onChange={(e) => setAngle(+e.target.value)} /></label>
              <label>Koyuluk % <input type="number" min={5} max={100} value={opacity} onChange={(e) => setOpacity(+e.target.value)} /></label>
              <label>Renk <select value={color} onChange={(e) => setColor(+e.target.value)}>{COLORS.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}</select></label>
            </>
          ) : (
            <>
              <label>Biçim <input data-testid="pn-format" value={format} onChange={(e) => setFormat(e.target.value)} /></label>
              <label>Konum <select value={pos} onChange={(e) => setPos(e.target.value as NumberPosition)}>{POS.map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}</select></label>
              <label>Boyut <input type="number" min={6} max={36} value={psize} onChange={(e) => setPsize(+e.target.value)} /></label>
              <label>İlk numara <input type="number" min={0} value={start} onChange={(e) => setStart(+e.target.value)} /></label>
              <label className="chk"><input type="checkbox" checked={skipFirst} onChange={(e) => setSkipFirst(e.target.checked)} /> İlk sayfaya numara koyma (kapak)</label>
              <p className="hint">{"{n}"} = sayfa numarası, {"{N}"} = toplam sayfa. Örnek: Sayfa {"{n}"} / {"{N}"}</p>
            </>
          )}
          <label>Sayfalar <input placeholder={`Boş = tümü (1-${sizes.length})`} value={range} onChange={(e) => setRange(e.target.value)} /></label>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button onClick={close}>Vazgeç</button>
          <button className="primary" data-testid="stamp-apply" onClick={() => void apply()}>Uygula</button>
        </div>
      </div>
    </div>
  );
}
