import { useEffect, useRef, useState } from "react";
import { ImageUp, PenLine, Trash2, X } from "lucide-react";
import { getFs } from "../../platform/fs";
import { useStore } from "../../store";
import { cropToInk, imageToTransparentSignature, loadSignatures, removeSignature, saveSignature, type SavedSignature } from "./storage";

function Pad({ onSave, onCancel }: { onSave: (s: { dataUrl: string; w: number; h: number }) => void; onCancel: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const ctx = cv.current!.getContext("2d")!;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#0a1e8c";
  }, []);
  const pos = (e: React.PointerEvent) => {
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
          const ctx = cv.current!.getContext("2d")!;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + 0.01, y + 0.01);
          ctx.stroke();
          setEmpty(false);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const [x, y] = pos(e);
          const ctx = cv.current!.getContext("2d")!;
          ctx.lineTo(x, y);
          ctx.stroke();
        }}
        onPointerUp={() => (drawing.current = false)}
        onPointerCancel={() => (drawing.current = false)}
      />
      <div className="row" style={{ marginTop: 8 }}>
        <button onClick={() => { cv.current!.getContext("2d")!.clearRect(0, 0, 640, 240); setEmpty(true); }}>Temizle</button>
        <button onClick={onCancel}>Vazgeç</button>
        <button className="primary" disabled={empty} data-testid="sigsave" onClick={() => { const r = cropToInk(cv.current!); if (r) onSave(r); }}>Kaydet</button>
      </div>
    </div>
  );
}

export function SignatureDialog() {
  const { signatureDialog, set } = useStore();
  const [list, setList] = useState<SavedSignature[]>(loadSignatures());
  const [drawing, setDrawing] = useState(false);
  if (!signatureDialog) return null;
  const close = () => set({ signatureDialog: false });
  const use = (s: { dataUrl: string; w: number; h: number }) => {
    set({ pendingSignature: s, mode: "place-signature", signatureDialog: false, selection: null, notice: { kind: "info", text: "İmzanın yerleşeceği yere tıklayın. Esc ile vazgeçin." } });
  };
  const add = (s: { dataUrl: string; w: number; h: number }) => {
    setList(saveSignature(s));
    setDrawing(false);
  };
  return (
    <div className="modal" onClick={close}>
      <div className="dlg" role="dialog" aria-label="İmza" onClick={(e) => e.stopPropagation()}>
        <div className="dhead"><h3>İmza</h3><button onClick={close} title="Kapat"><X size={16} /></button></div>
        {drawing ? (
          <Pad onSave={add} onCancel={() => setDrawing(false)} />
        ) : (
          <>
            {list.length === 0 && <p className="hint">Henüz kayıtlı imzanız yok. Çizerek veya bir görselden ekleyin; bir kez kaydedilir, sonra istediğiniz yere yerleştirirsiniz.</p>}
            <div className="siglist">
              {list.map((s) => (
                <div key={s.id} className="sigitem">
                  <button data-testid="sigitem" title="Bu imzayı yerleştir" onClick={() => use(s)}><img src={s.dataUrl} alt="imza" /></button>
                  <button title="Sil" onClick={() => setList(removeSignature(s.id))}><Trash2 size={14} /></button>
                </div>
              ))}
            </div>
            <div className="row">
              <button data-testid="signew" onClick={() => setDrawing(true)}><PenLine size={15} /> Yeni imza çiz</button>
              <button onClick={async () => {
                const f = await (await getFs()).openImageDialog();
                if (!f) return;
                const r = await imageToTransparentSignature(f.data);
                if (r) add(r);
              }}><ImageUp size={15} /> Görselden ekle</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
