import { useEffect, useRef, useState } from "react";
import { ImageUp, PenLine, Trash2, Type, X } from "lucide-react";
import { getFs } from "../../platform/fs";
import { getSettings, saveSettings } from "../../settings";
import { useStore } from "../../store";
import { estimateSkew, whiteToAlpha } from "./image-ops";
import { stampInitialsAll } from "./actions";
import dancing from "./fonts/DancingScript.ttf?url";
import marck from "./fonts/MarckScript-Regular.ttf?url";
import sacramento from "./fonts/Sacramento-Regular.ttf?url";
import { cropToInk, decodeImage, DEFAULT_THRESHOLD, loadSignatures, MAX_SIGNATURES, processScan, removeSignature, saveSignature, type SavedSignature, type SigKind } from "./storage";

type Img = { dataUrl: string; w: number; h: number };
const FONTS = [
  { name: "Dancing Script", url: dancing },
  { name: "Sacramento", url: sacramento },
  { name: "Marck Script", url: marck },
];
const loadedFonts = new Set<string>();
async function ensureFont(f: { name: string; url: string }): Promise<void> {
  if (loadedFonts.has(f.name)) return;
  const ff = new FontFace(f.name, `url(${f.url})`);
  await ff.load();
  document.fonts.add(ff);
  loadedFonts.add(f.name);
}

/** Oluşturulan imzanın kaydedilmeden önceki hali: tür seçimi + kaydet. */
function SaveBar({ img, onSave, onBack, children }: { img: Img | null; onSave: (i: Img, k: SigKind) => void; onBack: () => void; children?: React.ReactNode }) {
  const [kind, setKind] = useState<SigKind>("signature");
  return (
    <div className="row" style={{ marginTop: 8, alignItems: "center" }}>
      {children}
      <label className="chk"><input type="radio" checked={kind === "signature"} onChange={() => setKind("signature")} /> İmza</label>
      <label className="chk"><input type="radio" checked={kind === "initials"} onChange={() => setKind("initials")} /> Paraf</label>
      <button onClick={onBack}>Vazgeç</button>
      <button className="primary" disabled={!img} data-testid="sigsave" onClick={() => img && onSave(img, kind)}>Kaydet</button>
    </div>
  );
}

function Pad({ onSave, onBack }: { onSave: (i: Img, k: SigKind) => void; onBack: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const last = useRef<[number, number]>([0, 0]);
  const [empty, setEmpty] = useState(true);
  const [width, setWidth] = useState(3.2);
  const style = () => {
    const ctx = cv.current!.getContext("2d")!;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0a1e8c";
    return ctx;
  };
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = cv.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * cv.current!.width) / r.width, ((e.clientY - r.top) * cv.current!.height) / r.height];
  };
  return (
    <div>
      <canvas
        ref={cv}
        width={640}
        height={240}
        data-testid="sigpad"
        className="sigpad"
        onPointerDown={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId);
          drawing.current = true;
          const [x, y] = pos(e);
          last.current = [x, y];
          const ctx = style();
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 0.01, y + 0.01);
          ctx.stroke();
          setEmpty(false);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          // Yumuşatma: noktalar arası orta noktalara ikinci derece eğri
          const [x, y] = pos(e);
          const [lx, ly] = last.current;
          const ctx = style();
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.quadraticCurveTo(lx, ly, (lx + x) / 2, (ly + y) / 2);
          ctx.stroke();
          last.current = [(lx + x) / 2, (ly + y) / 2];
        }}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      <SaveBar img={empty ? null : { dataUrl: "", w: 0, h: 0 }} onBack={onBack} onSave={(_, k) => { const r = cropToInk(cv.current!); if (r) onSave(r, k); }}>
        <label className="chk">Kalem <input type="range" min={1.5} max={8} step={0.5} value={width} onChange={(e) => setWidth(+e.target.value)} /></label>
        <button onClick={() => { cv.current!.getContext("2d")!.clearRect(0, 0, 640, 240); setEmpty(true); }}>Temizle</button>
      </SaveBar>
    </div>
  );
}

function ScanTab({ onSave, onBack }: { onSave: (i: Img, k: SigKind) => void; onBack: () => void }) {
  const [src, setSrc] = useState<Awaited<ReturnType<typeof decodeImage>> | null>(null);
  const [thr, setThr] = useState(DEFAULT_THRESHOLD);
  const [skew, setSkew] = useState(0);
  const [msg, setMsg] = useState("");
  const out = src ? processScan(src, thr, skew) : null;
  const pick = async () => {
    const f = await (await getFs()).openImageDialog();
    if (!f) return;
    try {
      setSrc(await decodeImage(f.data));
      setMsg("");
    } catch {
      setMsg("Bu görsel okunamadı. PNG veya JPG kullanın.");
    }
  };
  return (
    <div>
      {!src && <button data-testid="sigscan-pick" onClick={() => void pick()}><ImageUp size={15} /> Görsel seç (PNG/JPG)</button>}
      {msg && <p className="hint">{msg}</p>}
      {src && (
        <>
          <div className="sigprev" data-testid="sigscan-prev">{out ? <img src={out.dataUrl} alt="önizleme" /> : <span className="hint">Mürekkep bulunamadı; eşiği düşürün.</span>}</div>
          <label className="chk">Arka plan temizliği <input data-testid="sig-thr" type="range" min={150} max={250} value={thr} onChange={(e) => setThr(+e.target.value)} /></label>
          <label className="chk">Eğiklik <input data-testid="sig-skew" type="range" min={-15} max={15} step={0.5} value={skew} onChange={(e) => setSkew(+e.target.value)} /> {skew}°</label>
          <button onClick={() => { setSkew(-estimateSkew(whiteToAlpha(src, thr))); }}>Otomatik düzelt</button>
          <SaveBar img={out} onBack={onBack} onSave={(i, k) => onSave(i, k)} />
        </>
      )}
      {!src && <div className="row" style={{ marginTop: 8 }}><button onClick={onBack}>Vazgeç</button></div>}
    </div>
  );
}

function TypeTab({ onSave, onBack }: { onSave: (i: Img, k: SigKind) => void; onBack: () => void }) {
  const [name, setName] = useState("");
  const [fi, setFi] = useState(0);
  const [prev, setPrev] = useState<Img | null>(null);
  useEffect(() => {
    let dead = false;
    void (async () => {
      if (!name.trim()) return void setPrev(null);
      await ensureFont(FONTS[fi]);
      const c = document.createElement("canvas");
      c.width = 900;
      c.height = 300;
      const ctx = c.getContext("2d")!;
      let size = 140;
      ctx.font = `${size}px "${FONTS[fi].name}"`;
      const w = ctx.measureText(name).width;
      if (w > 820) size = Math.floor((size * 820) / w);
      ctx.font = `${size}px "${FONTS[fi].name}"`;
      ctx.fillStyle = "#0a1e8c";
      ctx.textBaseline = "middle";
      ctx.fillText(name, 40, 150);
      if (!dead) setPrev(cropToInk(c, 6));
    })();
    return () => {
      dead = true;
    };
  }, [name, fi]);
  return (
    <div>
      <input data-testid="sigtype-name" placeholder="Adınızı yazın" value={name} onChange={(e) => setName(e.target.value)} style={{ width: "100%" }} />
      <div className="row" style={{ margin: "6px 0" }}>
        {FONTS.map((f, i) => <button key={f.name} className={fi === i ? "on" : ""} onClick={() => setFi(i)}>{f.name}</button>)}
      </div>
      <div className="sigprev" data-testid="sigtype-prev">{prev ? <img src={prev.dataUrl} alt="önizleme" /> : <span className="hint">Adınızı yazınca burada görünür.</span>}</div>
      <SaveBar img={prev} onBack={onBack} onSave={onSave} />
    </div>
  );
}

type Tab = "list" | "draw" | "scan" | "type";

export function SignatureDialog() {
  const { signatureDialog, signDate, set } = useStore();
  const [list, setList] = useState<SavedSignature[]>([]);
  const [tab, setTab] = useState<Tab>("list");
  const [skipFirst, setSkipFirst] = useState(true);
  const [seen, setSeen] = useState(getSettings().sigNoticeSeen);
  const [full, setFull] = useState(false);
  useEffect(() => {
    if (signatureDialog) {
      setTab("list");
      setFull(false);
      void loadSignatures().then(setList);
    }
  }, [signatureDialog]);
  if (!signatureDialog) return null;
  const close = () => set({ signatureDialog: false });
  const use = (s: Img) => {
    set({ pendingSignature: s, mode: "place-signature", signatureDialog: false, selection: null, notice: { kind: "info", text: "İmzanın yerleşeceği yere tıklayın. Esc ile vazgeçin." } });
  };
  const add = async (s: Img, kind: SigKind) => {
    const r = await saveSignature({ ...s, kind });
    setList(r.list);
    setFull(r.full);
    if (!r.full) setTab("list");
  };
  const sigs = list.filter((s) => s.kind === "signature");
  const ini = list.find((s) => s.kind === "initials");
  return (
    <div className="modal" onClick={close}>
      <div className="dlg" role="dialog" aria-label="İmza" onClick={(e) => e.stopPropagation()}>
        <div className="dhead"><h3>İmza</h3><button onClick={close} title="Kapat"><X size={16} /></button></div>
        {!seen && (
          <div className="authorbox" data-testid="sig-notice">
            Bu, imzanızın görüntüsünü ekler; resmi e-İmza yerine geçmez.
            <div className="row"><button onClick={() => { saveSettings({ sigNoticeSeen: true }); setSeen(true); }}>Anladım</button></div>
          </div>
        )}
        {tab === "draw" && <Pad onSave={(i, k) => void add(i, k)} onBack={() => setTab("list")} />}
        {tab === "scan" && <ScanTab onSave={(i, k) => void add(i, k)} onBack={() => setTab("list")} />}
        {tab === "type" && <TypeTab onSave={(i, k) => void add(i, k)} onBack={() => setTab("list")} />}
        {tab === "list" && (
          <>
            {list.length === 0 && <p className="hint">Henüz kayıtlı imzanız yok. Çizerek, görselden veya yazarak ekleyin; bir kez kaydedilir, sonra istediğiniz yere yerleştirirsiniz. İmza yalnızca bu bilgisayarda saklanır.</p>}
            {full && <p className="hint" data-testid="sig-full">En fazla {MAX_SIGNATURES} imza saklanır; yenisini eklemek için birini silin.</p>}
            <div className="siglist">
              {sigs.map((s) => (
                <div key={s.id} className="sigitem">
                  <button data-testid="sigitem" title="Bu imzayı yerleştir" onClick={() => use(s)}><img src={s.dataUrl} alt="imza" /></button>
                  <button title="Sil" onClick={() => void removeSignature(s.id).then(setList)}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
            {ini && (
              <div className="sigini" data-testid="sig-initials">
                <b>Paraf</b>
                <div className="sigitem">
                  <button data-testid="iniitem" title="Parafı yerleştir" onClick={() => use(ini)}><img src={ini.dataUrl} alt="paraf" /></button>
                  <button title="Sil" onClick={() => void removeSignature(ini.id).then(setList)}><Trash2 size={14} /></button>
                </div>
                <div className="row">
                  <label className="chk"><input type="checkbox" checked={skipFirst} onChange={(e) => setSkipFirst(e.target.checked)} /> İlk sayfa hariç</label>
                  <button data-testid="ini-all" onClick={() => void stampInitialsAll(ini.dataUrl, skipFirst)}>Tüm sayfalara paraf at</button>
                </div>
              </div>
            )}
            <label className="chk"><input data-testid="sig-date" type="checkbox" checked={signDate} onChange={(e) => set({ signDate: e.target.checked })} /> İmzanın altına tarih ekle (GG.AA.YYYY)</label>
            <div className="row">
              <button data-testid="signew" onClick={() => setTab("draw")}><PenLine size={15} /> Çiz</button>
              <button data-testid="sigscan" onClick={() => setTab("scan")}><ImageUp size={15} /> Görselden</button>
              <button data-testid="sigtype" onClick={() => setTab("type")}><Type size={15} /> Yazarak</button>
            </div>
            <p className="hint">İmza sayfanın parçası olarak kaydedilir; başka programlarda yorum gibi silinemez veya kopyalanamaz.</p>
          </>
        )}
      </div>
    </div>
  );
}
