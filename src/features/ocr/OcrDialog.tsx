import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { engine } from "../../engine-instance";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";
import { parseRange } from "../pages/ops";
import { DEFAULT_PREP, defaultPaths, runOcr, type OcrProgress } from "./ocr";

export function OcrDialog() {
  const { ocrDialog, sizes, set } = useStore();
  const [scope, setScope] = useState<"empty" | "all" | "range">("empty");
  const [range, setRange] = useState("");
  const [empty, setEmpty] = useState<number[] | null>(null);
  const [prog, setProg] = useState<OcrProgress | null>(null);
  const [err, setErr] = useState("");
  const [fix, setFix] = useState(true);
  const cancel = useRef({ cancelled: false });

  useEffect(() => {
    if (!ocrDialog) return;
    setErr("");
    setProg(null);
    void engine.pagesWithoutText().then((e) => {
      setEmpty(e);
      setScope(e.length ? "empty" : "all");
    });
  }, [ocrDialog]);

  if (!ocrDialog) return null;
  const busy = prog !== null;
  const close = () => {
    if (busy) cancel.current.cancelled = true;
    else set({ ocrDialog: false });
  };

  const start = async () => {
    const pages = scope === "empty" ? (empty ?? []) : scope === "all" ? sizes.map((_, i) => i) : parseRange(range, sizes.length);
    if (!pages || !pages.length) return setErr(scope === "range" ? `Sayfa aralığı geçersiz. Örnek: 1-3,5 (en fazla ${sizes.length})` : "İşlenecek sayfa yok.");
    setErr("");
    cancel.current = { cancelled: false };
    setProg({ page: pages[0], done: 0, total: pages.length });
    try {
      const res = await runOcr(
        { renderPage: async (i, s) => await engine.renderPage(i, s), renderForOcr: async (i, s, o) => await engine.renderForOcr(i, s, o) },
        pages,
        defaultPaths(),
        setProg,
        cancel.current,
        fix ? DEFAULT_PREP : null,
      );
      const n = await engine.addOcrLayer(res);
      set({ ocrDialog: false, version: useStore.getState().version + 1, notice: { kind: "info", text: n ? `OCR tamamlandı: ${res.length} sayfada ${n} kelime tanındı. Artık aranabilir ve seçilebilir. Kaydedince uygulanır.` : "Hiç metin tanınamadı; belge değişmedi." } });
      await refreshHistory();
    } catch (e) {
      console.error(e);
      setErr("OCR başarısız oldu. Belge değişmedi.");
    }
    setProg(null);
  };

  const pct = prog ? Math.round((prog.done / prog.total) * 100) : 0;
  return (
    <div className="modal" onClick={busy ? undefined : close}>
      <div className="dlg" style={{ width: 480 }} role="dialog" aria-label="OCR" onClick={(e) => e.stopPropagation()}>
        <div className="dhead"><h3>Taranmış belgeyi aranabilir yap (OCR)</h3>{!busy && <button onClick={close} title="Kapat"><X size={16} /></button>}</div>
        <p className="hint">Sayfa görüntüsünden Türkçe metni tanır ve sayfanın üstüne <b>görünmez</b> bir metin katmanı ekler. Sayfa aynı görünür; arama ve metin seçimi çalışır. Tamamen çevrimdışı çalışır.</p>
        <div className="levels">
          <label className={"level" + (scope === "empty" ? " on" : "")}>
            <input type="radio" name="ocrs" data-testid="ocr-empty" disabled={busy || !empty?.length} checked={scope === "empty"} onChange={() => setScope("empty")} />
            <span><b>Yalnızca metni olmayan sayfalar</b><br /><small>{empty === null ? "Taranıyor…" : empty.length ? `${empty.length} sayfa (taranmış görünüyor)` : "Metni olmayan sayfa yok"}</small></span>
          </label>
          <label className={"level" + (scope === "all" ? " on" : "")}>
            <input type="radio" name="ocrs" data-testid="ocr-all" disabled={busy} checked={scope === "all"} onChange={() => setScope("all")} />
            <span><b>Tüm sayfalar</b> ({sizes.length})<br /><small>Zaten metni olan sayfalarda çift metin oluşabilir.</small></span>
          </label>
          <label className={"level" + (scope === "range" ? " on" : "")}>
            <input type="radio" name="ocrs" disabled={busy} checked={scope === "range"} onChange={() => setScope("range")} />
            <span><b>Sayfa aralığı</b> <input data-testid="ocr-range" placeholder="1-3,5" value={range} disabled={busy} onFocus={() => setScope("range")} onChange={(e) => setRange(e.target.value)} style={{ width: 110 }} /></span>
          </label>
        </div>
        <label className="chk" style={{ margin: "6px 0" }}><input type="checkbox" data-testid="ocr-fix" checked={fix} disabled={busy} onChange={(e) => setFix(e.target.checked)} /> Eğik, gölgeli veya lekeli taramayı önce düzelt (önerilir; biraz daha yavaş)</label>
        {busy && (
          <div data-testid="ocr-progress">
            <div className="bar"><div style={{ width: `${pct}%` }} /></div>
            <p className="hint">Sayfa {Math.min(prog.done + 1, prog.total)} / {prog.total} işleniyor… (ilk sayfada dil verisi yüklenir)</p>
          </div>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button data-testid="ocr-cancel" onClick={close}>{busy ? "İptal" : "Vazgeç"}</button>
          <button className="primary" data-testid="ocr-start" disabled={busy || empty === null} onClick={() => void start()}>OCR başlat</button>
        </div>
        <p className="hint">Doğruluk taramanın kalitesine bağlıdır; el yazısı tanınmaz. Sonuçta hata olabilir, önemli metinleri kontrol edin.</p>
      </div>
    </div>
  );
}
