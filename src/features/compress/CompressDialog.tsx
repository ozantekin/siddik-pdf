import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { engine } from "../../engine-instance";
import type { CompressLevel, CompressResult } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";

const LEVELS: { v: CompressLevel; name: string; desc: string }[] = [
  { v: "small", name: "En küçük dosya", desc: "E-postayla göndermek için. Görseller belirgin biçimde küçülür, ince ayrıntı kaybolabilir." },
  { v: "balanced", name: "Dengeli", desc: "Çoğu belge için önerilir. Ekranda ve yazıcıda iyi görünür." },
  { v: "high", name: "Yüksek kalite", desc: "Görsel kalitesini korur, daha az küçülür." },
];

export const fmtSize = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1).replace(".", ",")} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

export function CompressDialog() {
  const { compressDialog, set } = useStore();
  const [level, setLevel] = useState<CompressLevel>("balanced");
  const [est, setEst] = useState<CompressResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!compressDialog) return;
    let dead = false;
    setEst(null);
    setErr("");
    void engine.estimateCompression(level).then((r) => !dead && setEst(r)).catch(() => !dead && setErr("Boyut hesaplanamadı."));
    return () => {
      dead = true;
    };
  }, [compressDialog, level]);

  if (!compressDialog) return null;
  const close = () => set({ compressDialog: false });
  const apply = async () => {
    setBusy(true);
    try {
      const r = await engine.compress(level);
      set({ compressDialog: false, version: useStore.getState().version + 1, notice: { kind: "info", text: `Sıkıştırıldı: ${fmtSize(r.before)} → ${fmtSize(r.after)}. Kaydedince uygulanır; geri al çalışır.` } });
      await refreshHistory();
    } catch (e) {
      console.error(e);
      setErr("Sıkıştırma başarısız oldu. Belge değişmedi.");
    }
    setBusy(false);
  };
  const saved = est ? Math.round((1 - est.after / est.before) * 100) : 0;
  return (
    <div className="modal" onClick={close}>
      <div className="dlg" style={{ width: 500 }} role="dialog" aria-label="Sıkıştır" onClick={(e) => e.stopPropagation()}>
        <div className="dhead"><h3>Dosyayı sıkıştır</h3><button onClick={close} title="Kapat"><X size={16} /></button></div>
        <div className="levels">
          {LEVELS.map((l) => (
            <label key={l.v} className={"level" + (level === l.v ? " on" : "")}>
              <input type="radio" name="lvl" data-testid={`lvl-${l.v}`} checked={level === l.v} onChange={() => setLevel(l.v)} />
              <span><b>{l.name}</b><br /><small>{l.desc}</small></span>
            </label>
          ))}
        </div>
        <p data-testid="est" className="est">
          {err || (est === null ? "Boyut hesaplanıyor…" : est.images === 0 ? `Bu belgede küçültülebilecek görsel yok (${fmtSize(est.before)}).` : `${fmtSize(est.before)} → yaklaşık ${fmtSize(est.after)} (%${saved} küçülme, ${est.images} görsel)`)}
        </p>
        <div className="row">
          <button onClick={close}>Vazgeç</button>
          <button className="primary" data-testid="compress-apply" disabled={busy || !est || est.images === 0} onClick={() => void apply()}>{busy ? "Sıkıştırılıyor…" : "Sıkıştır"}</button>
        </div>
        <p className="hint">Görseller JPEG olarak yeniden yazılır; metin ve vektörler değişmez. Orijinal dosya kaydedene kadar korunur (ilk kayıtta yedeği alınır).</p>
      </div>
    </div>
  );
}
