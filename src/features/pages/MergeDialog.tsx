import { useState } from "react";
import { engine } from "../../engine-instance";
import { errorCode } from "../../pdf-engine/errors";
import { getFs } from "../../platform/fs";
import { useStore } from "../../store";
import { loadFile } from "../../file-ops";

interface Item { name: string; data: Uint8Array }

/** PDF'leri Birleştir: dosya listesi, sıra değiştirme, tek PDF olarak kaydet. */
export function MergeDialog() {
  const open = useStore((s) => s.mergeDialog);
  const set = useStore((s) => s.set);
  const [items, setItems] = useState<Item[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  if (!open) return null;

  const add = async () => {
    const f = await (await getFs()).openDialog();
    if (f) setItems((l) => [...l, { name: f.name, data: f.data }]);
  };
  const move = (i: number, d: -1 | 1) => setItems((l) => { const a = [...l]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; });
  const close = () => { setItems([]); setErr(""); set({ mergeDialog: false }); };
  const go = async () => {
    setErr(""); setBusy(true);
    try {
      const out = await engine.mergePdfs(items.map((x) => x.data));
      const path = await (await getFs()).saveAsDialog("birlesik.pdf", out);
      if (path) { close(); await loadFile({ name: path.split(/[\\/]/).pop() ?? "birlesik.pdf", path, data: out }); }
    } catch (e) {
      setErr(errorCode(e) ? (e as Error).message : "Birleştirme tamamlanamadı.");
    } finally { setBusy(false); }
  };

  return (
    <div className="modal" role="dialog" aria-label="PDF'leri Birleştir">
      <div className="dlg" style={{ width: 520 }}>
        <h3 style={{ marginTop: 0 }}>PDF'leri Birleştir</h3>
        <p>Dosyaları ekleyin, sırayı oklarla ayarlayın. Sonuç yeni bir PDF olarak kaydedilir; özgün dosyalarınız değişmez.</p>
        <ol data-testid="merge-list" style={{ paddingLeft: 20, display: "grid", gap: 4 }}>
          {items.map((it, i) => (
            <li key={i}>
              <span>{it.name}</span>{" "}
              <button aria-label="Yukarı" disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
              <button aria-label="Aşağı" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</button>
              <button aria-label="Kaldır" onClick={() => setItems((l) => l.filter((_, k) => k !== i))}>×</button>
            </li>
          ))}
        </ol>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row" style={{ justifyContent: "space-between" }}>
          <button data-testid="merge-add" onClick={() => void add()}>Dosya ekle…</button>
          <span>
            <button onClick={close}>Kapat</button>{" "}
            <button className="primary" data-testid="merge-go" disabled={items.length < 2 || busy} onClick={() => void go()}>Birleştir ve kaydet</button>
          </span>
        </div>
      </div>
    </div>
  );
}
