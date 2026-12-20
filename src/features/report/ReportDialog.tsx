import { useState } from "react";
import { X } from "lucide-react";
import { useStore } from "../../store";
import { buildReport, revealFile } from "../../diagnostics/report";
import { logError } from "../../diagnostics/logger";

export function ReportDialog() {
  const { reportDialog, fileName, set } = useStore();
  const [what, setWhat] = useState("");
  const [happened, setHappened] = useState("");
  const [includePdf, setIncludePdf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [err, setErr] = useState("");
  if (!reportDialog) return null;
  const close = () => { set({ reportDialog: false }); setDone(null); setErr(""); setWhat(""); setHappened(""); setIncludePdf(false); };
  const make = async () => {
    setBusy(true); setErr("");
    try { setDone(await buildReport({ what, happened, includePdf })); }
    catch (e) { logError("rapor_hazirlanamadi", e); setErr(e instanceof Error && e.message.startsWith("Bu özellik") ? e.message : "Paket hazırlanamadı. Masaüstüne yazma izni olmayabilir."); }
    setBusy(false);
  };
  return (
    <div className="modal" onClick={close}>
      <div className="dlg" style={{ width: 520 }} role="dialog" aria-label="Sorun Bildir" onClick={(e) => e.stopPropagation()}>
        <div className="dhead"><h3>Sorun Bildir</h3><button onClick={close} title="Kapat"><X size={16} /></button></div>
        {done ? (
          <>
            <p>Paket masaüstünüze hazırlandı:</p>
            <p><b>{done.split(/[\\/]/).pop()}</b></p>
            <p>Bu dosyayı <b>WhatsApp veya e-postayla geliştiriciye gönderin</b>. Hiçbir şey kendiliğinden gönderilmedi.</p>
            <div className="dfoot"><button onClick={() => void revealFile(done)} data-testid="report-reveal">Dosyanın yerini aç</button><button className="primary" onClick={close}>Tamam</button></div>
          </>
        ) : (
          <>
            <label>Ne yapmaya çalışıyordunuz?<textarea rows={3} style={{ width: "100%" }} value={what} onChange={(e) => setWhat(e.target.value)} data-testid="report-what" /></label>
            <label>Ne oldu?<textarea rows={3} style={{ width: "100%" }} value={happened} onChange={(e) => setHappened(e.target.value)} data-testid="report-happened" /></label>
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", margin: "8px 0" }}>
              <input type="checkbox" checked={includePdf} disabled={!fileName} onChange={(e) => setIncludePdf(e.target.checked)} data-testid="report-pdf" />
              <span>Şu an açık olan PDF'i de ekle<br /><small>Belgeniz yalnızca geliştiriciye gider; paket sizin bilgisayarınızda hazırlanır.</small></span>
            </label>
            <p><small>Pakete yazdıklarınız, çalışma kayıtları (belge içeriği ve dosya yolları içermez) ve sürüm/sistem bilgisi girer.</small></p>
            {err && <p className="notice error">{err}</p>}
            <div className="dfoot"><button onClick={close}>Vazgeç</button><button className="primary" disabled={busy} onClick={() => void make()} data-testid="report-make">{busy ? "Hazırlanıyor…" : "Paketi Hazırla"}</button></div>
          </>
        )}
      </div>
    </div>
  );
}

export function CrashBanner() {
  const { crashBanner, set } = useStore();
  if (!crashBanner) return null;
  return (
    <div className="crash-banner" role="alert">
      <span>{crashBanner}</span>
      <button onClick={() => set({ reportDialog: true, crashBanner: null })}>Sorun Bildir</button>
      <button onClick={() => set({ crashBanner: null })} title="Kapat"><X size={14} /></button>
    </div>
  );
}
