import { useState } from "react";
import { ArrowDownToLine, ArrowUpToLine, RotateCcw, RotateCw, Replace, Trash2 } from "lucide-react";
import { useStore } from "../../store";
import { arrangeSelected, deleteSelected, replaceSelected, rotateSelected, rotateSelectedBy } from "./actions";

export function ImagePanel() {
  const sel = useStore((s) => s.selection);
  const [deg, setDeg] = useState("15");
  if (sel?.kind !== "image") return null;
  const [x0, y0, x1, y1] = sel.bbox;
  const f = (n: number) => n.toFixed(1);
  return (
    <>
      <h3>Görüntü</h3>
      <p className="hint">Konum: {f(x0)}, {f(y0)} pt<br />Boyut: {f(x1 - x0)} × {f(y1 - y0)} pt</p>
      <div className="row">
        <button title="Sola döndür" onClick={() => void rotateSelected(-1)}><RotateCcw size={16} /></button>
        <button title="Sağa döndür" onClick={() => void rotateSelected(1)}><RotateCw size={16} /></button>
        <button title="Değiştir" onClick={() => void replaceSelected()}><Replace size={16} /></button>
        <button title="Sil (Delete)" onClick={() => void deleteSelected()}><Trash2 size={16} /></button>
      </div>
      <div className="row">
        <button title="En öne al" data-testid="img-front" onClick={() => void arrangeSelected("front")}><ArrowUpToLine size={16} /> Öne</button>
        <button title="En arkaya al (yazının arkasına)" data-testid="img-back" onClick={() => void arrangeSelected("back")}><ArrowDownToLine size={16} /> Arkaya</button>
      </div>
      <div className="row">
        <input data-testid="img-deg" type="number" step={1} style={{ width: 60 }} value={deg} onChange={(e) => setDeg(e.target.value)} aria-label="Döndürme açısı (derece)" />
        <button data-testid="img-rot" onClick={() => void rotateSelectedBy(+deg)}>° sağa döndür</button>
        <button onClick={() => void rotateSelectedBy(-deg)}>° sola</button>
      </div>
      <p className="hint">Sürükleyerek taşıyın, köşelerden orantılı boyutlandırın. Ok tuşları 1 pt, Shift+ok 10 pt taşır.</p>
    </>
  );
}
