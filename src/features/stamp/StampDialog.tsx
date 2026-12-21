import { useEffect, useState } from "react";
import { getFs } from "../../platform/fs";
import { getSettings, saveSettings } from "../../settings";
import { X } from "lucide-react";
import { engine } from "../../engine-instance";
import type { NumberPosition, RGB, StampCounts, StampLayer } from "../../pdf-engine/text-model";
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
  const { stampDialog, sizes, fileName, set } = useStore();
  const P = getSettings().stampPrefs as Record<string, never>;
  const [tab, setTab] = useState<"wm" | "hf" | "pn">("wm");
  const [counts, setCounts] = useState<StampCounts>({ wm: 0, hf: 0 });
  const [wmKind, setWmKind] = useState<"text" | "image">("text");
  const [wmImg, setWmImg] = useState<{ name: string; data: Uint8Array } | null>(null);
  const [layer, setLayer] = useState<StampLayer>((P.layer as StampLayer) ?? "front");
  const [scale, setScale] = useState<number>((P.scale as number) ?? 50);
  const [hdr, setHdr] = useState<[string, string, string]>((P.hdr as never) ?? ["", "", ""]);
  const [ftr, setFtr] = useState<[string, string, string]>((P.ftr as never) ?? ["", "Sayfa {sayfa} / {toplam}", ""]);
  const [hsize, setHsize] = useState<number>((P.hsize as number) ?? 10);
  const [range, setRange] = useState("");
  const [text, setText] = useState<string>((P.text as string) ?? "GİZLİ");
  const [wsize, setWsize] = useState<number>((P.wsize as number) ?? 80);
  const [opacity, setOpacity] = useState<number>((P.opacity as number) ?? 25);
  const [angle, setAngle] = useState<number>((P.angle as number) ?? 45);
  const [color, setColor] = useState<number>((P.color as number) ?? 0);
  const [format, setFormat] = useState("{n} / {N}");
  const [pos, setPos] = useState<NumberPosition>("bottom-center");
  const [psize, setPsize] = useState(10);
  const [start, setStart] = useState(1);
  const [skipFirst, setSkipFirst] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (stampDialog) void engine.countStamps().then(setCounts);
  }, [stampDialog]);
  if (!stampDialog) return null;
  const close = () => set({ stampDialog: false });

  const remove = async (k: "wm" | "hf") => {
    const n = await engine.removeStamps(k);
    set({ stampDialog: false, version: useStore.getState().version + 1, notice: { kind: "info", text: n ? "Kaldırıldı (geri alınabilir)." : "Kaldırılacak bir şey bulunamadı." } });
    await refreshHistory();
  };

  const apply = async () => {
    const pages = range.trim() ? parseRange(range, sizes.length) : sizes.map((_, i) => i);
    if (!pages) return setErr(`Sayfa aralığı geçersiz. Örnek: 1-3,5 (en fazla ${sizes.length})`);
    try {
      if (tab === "wm") {
        if (wmKind === "text") {
          if (!text.trim()) return setErr("Filigran metni boş olamaz.");
          await engine.addWatermark(pages, { text, size: wsize, color: COLORS[color].c, opacity: opacity / 100, angle, layer });
        } else {
          if (!wmImg) return setErr("Önce bir görsel seçin.");
          await engine.addImageWatermark(pages, wmImg.data, { scale: scale / 100, opacity: opacity / 100, angle, layer });
        }
      } else if (tab === "hf") {
        if (![...hdr, ...ftr].some((t) => t.trim())) return setErr("En az bir alana metin yazın.");
        const d = new Date();
        const date = `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
        await engine.addHeaderFooter(pages, { header: hdr, footer: ftr, size: hsize, color: [0, 0, 0], start, skipFirst, fileName: (fileName ?? "").replace(/\.pdf$/i, ""), date });
      } else {
        if (!format.includes("{n}") && !format.includes("{sayfa}")) return setErr("Biçimde {n} (sayfa numarası) bulunmalı.");
        await engine.addPageNumbers(pages, { format, position: pos, size: psize, start, skipFirst, color: [0, 0, 0] });
      }
      saveSettings({ stampPrefs: { text, wsize, opacity, angle, color, layer, scale, hdr, ftr, hsize } });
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
        <div className="dhead"><h3>Filigran / Üst-Alt Bilgi / Sayfa No</h3><button onClick={close} title="Kapat"><X size={16} /></button></div>
        <div className="row" style={{ margin: "8px 0" }}>
          <button className={tab === "wm" ? "on" : ""} data-testid="tab-wm" onClick={() => { setTab("wm"); setErr(""); }}>Filigran</button>
          <button className={tab === "hf" ? "on" : ""} data-testid="tab-hf" onClick={() => { setTab("hf"); setErr(""); }}>Üst / alt bilgi</button>
          <button className={tab === "pn" ? "on" : ""} data-testid="tab-pn" onClick={() => { setTab("pn"); setErr(""); }}>Sayfa numarası</button>
        </div>
        <div className="form">
          {tab === "wm" ? (
            <>
              <div className="row">
                <label className="chk"><input type="radio" checked={wmKind === "text"} onChange={() => setWmKind("text")} /> Metin</label>
                <label className="chk"><input type="radio" data-testid="wm-kind-image" checked={wmKind === "image"} onChange={() => setWmKind("image")} /> Görsel</label>
              </div>
              {wmKind === "text" ? (
                <>
                  <label>Metin <input data-testid="wm-text" value={text} onChange={(e) => setText(e.target.value)} /></label>
                  <label>Boyut <input type="number" min={10} max={300} value={wsize} onChange={(e) => setWsize(+e.target.value)} /></label>
                </>
              ) : (
                <>
                  <button data-testid="wm-pick" onClick={async () => { const f = await (await getFs()).openImageDialog(); if (f) { setWmImg({ name: f.name, data: f.data }); setErr(""); } }}>{wmImg ? `Görsel: ${wmImg.name}` : "Görsel seç (PNG/JPG)"}</button>
                  <label>Genişlik (% sayfa) <input type="number" min={5} max={100} value={scale} onChange={(e) => setScale(+e.target.value)} /></label>
                </>
              )}
              <label>Katman <select data-testid="wm-layer" value={layer} onChange={(e) => setLayer(e.target.value as StampLayer)}><option value="front">Metnin önünde</option><option value="back">Metnin arkasında</option></select></label>
              {layer === "back" && <p className="hint">Arkada olan filigran, sayfası düz renkle doldurulmuş belgelerde görünmeyebilir.</p>}
              <label>Açı (derece) <input type="number" min={-90} max={90} value={angle} onChange={(e) => setAngle(+e.target.value)} /></label>
              <label>Koyuluk % <input type="number" min={5} max={100} value={opacity} onChange={(e) => setOpacity(+e.target.value)} /></label>
              {wmKind === "text" && <label>Renk <select value={color} onChange={(e) => setColor(+e.target.value)}>{COLORS.map((c, i) => <option key={c.name} value={i}>{c.name}</option>)}</select></label>}
            </>
          ) : tab === "hf" ? (
            <>
              <p className="hint">Boş bırakılan alan atlanır. Değişkenler: {"{sayfa} {toplam} {tarih} {dosyaadı}"}</p>
              <b>Üst bilgi</b>
              <div className="row">{[0, 1, 2].map((k) => <input key={k} data-testid={`hdr-${k}`} placeholder={["Sol", "Orta", "Sağ"][k]} value={hdr[k]} onChange={(e) => setHdr(hdr.map((v, i) => (i === k ? e.target.value : v)) as never)} />)}</div>
              <b>Alt bilgi</b>
              <div className="row">{[0, 1, 2].map((k) => <input key={k} data-testid={`ftr-${k}`} placeholder={["Sol", "Orta", "Sağ"][k]} value={ftr[k]} onChange={(e) => setFtr(ftr.map((v, i) => (i === k ? e.target.value : v)) as never)} />)}</div>
              <label>Boyut <input type="number" min={6} max={36} value={hsize} onChange={(e) => setHsize(+e.target.value)} /></label>
              <label>İlk numara <input type="number" min={0} value={start} onChange={(e) => setStart(+e.target.value)} /></label>
              <label className="chk"><input type="checkbox" checked={skipFirst} onChange={(e) => setSkipFirst(e.target.checked)} /> İlk sayfaya koyma (kapak)</label>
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
        {(counts.wm > 0 || counts.hf > 0) && (
          <div className="row" style={{ marginTop: 8 }} data-testid="stamp-remove">
            <span className="hint">Bu belgede: {counts.wm} sayfada filigran, {counts.hf} sayfada üst/alt bilgi/numara.</span>
            {counts.wm > 0 && <button data-testid="rm-wm" onClick={() => void remove("wm")}>Filigranı kaldır</button>}
            {counts.hf > 0 && <button data-testid="rm-hf" onClick={() => void remove("hf")}>Üst/alt bilgiyi kaldır</button>}
          </div>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button onClick={close}>Vazgeç</button>
          <button className="primary" data-testid="stamp-apply" onClick={() => void apply()}>Uygula</button>
        </div>
      </div>
    </div>
  );
}
