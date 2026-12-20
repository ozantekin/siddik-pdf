import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../../store";
import { cancelPrint, pagesFor, releasePrintJob, startPrint, type PrintRange } from "./print";

/** Yazdırma penceresi + yalnızca yazdırmada görünen gizli sayfa alanı. */
export function PrintDialog() {
  const { printDialog, printJob, sizes, currentPage, canPrint, set } = useStore();
  const [kind, setKind] = useState<PrintRange["kind"]>("all");
  const [text, setText] = useState("");
  const [fit, setFit] = useState(true);
  const [progress, setProgress] = useState<number | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    const after = () => releasePrintJob();
    window.addEventListener("afterprint", after);
    return () => window.removeEventListener("afterprint", after);
  }, []);

  const pages = pagesFor(kind === "custom" ? { kind, text } : { kind } as PrintRange, sizes.length, currentPage);
  const busy = progress !== null;
  const close = () => { cancelPrint(); setProgress(null); setErr(""); set({ printDialog: false }); };

  return (
    <>
      {createPortal(
        <div id="print-root" aria-hidden>
          {printJob?.urls.map((u, i) => <img key={u} src={u} alt="" style={{ ["--w" as string]: `${printJob.sizes[i].width}pt`, ["--h" as string]: `${printJob.sizes[i].height}pt` }} />)}
        </div>,
        document.body,
      )}
      {printDialog && (
        <div className="modal" role="dialog" aria-label="Yazdır">
          <div className="dlg" style={{ width: 420 }}>
            <h3 style={{ marginTop: 0 }}>Yazdır</h3>
            {!canPrint ? (
              <p className="err" role="alert">Bu belgenin sahibi yazdırmaya izin vermiyor.</p>
            ) : (
              <div className="form">
                <label><input type="radio" name="pr" checked={kind === "all"} onChange={() => setKind("all")} /> Tüm sayfalar ({sizes.length})</label>
                <label><input type="radio" name="pr" checked={kind === "current"} onChange={() => setKind("current")} /> Yalnızca bu sayfa ({currentPage + 1})</label>
                <label><input type="radio" name="pr" checked={kind === "custom"} onChange={() => setKind("custom")} /> Aralık: <input data-testid="print-range" placeholder="1-3,5" value={text} onFocus={() => setKind("custom")} onChange={(e) => setText(e.target.value)} style={{ width: 120 }} /></label>
                <label><input type="checkbox" checked={fit} onChange={(e) => setFit(e.target.checked)} /> Kâğıda sığdır (kapalıysa gerçek boyut)</label>
                {kind === "custom" && !pages && <p className="err" role="alert">Aralık geçersiz. Örnek: 1-3,5</p>}
                {err && <p className="err" role="alert">{err}</p>}
                {busy && <p role="status">Sayfalar hazırlanıyor… {progress} / {pages?.length ?? 0}</p>}
              </div>
            )}
            <div className="row" style={{ marginTop: 12, justifyContent: "flex-end" }}>
              <button onClick={close}>{busy ? "Vazgeç" : "Kapat"}</button>
              {canPrint && (
                <button className="primary" data-testid="print-go" disabled={!pages || busy} onClick={() => {
                  setErr(""); setProgress(0);
                  void startPrint(pages!, fit, setProgress)
                    .then(() => { setProgress(null); set({ printDialog: false }); })
                    .catch((e: unknown) => { setProgress(null); if ((e as Error).message !== "iptal") setErr("Yazdırma başlatılamadı. Belge çok büyük olabilir; daha az sayfa seçip tekrar deneyin."); });
                }}>Yazdır…</button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
