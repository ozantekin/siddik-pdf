import { RotateCcw, RotateCw, Replace, Trash2 } from "lucide-react";
import { useStore } from "../../store";
import { deleteSelected, replaceSelected, rotateSelected } from "./actions";

export function ImagePanel() {
  const sel = useStore((s) => s.selection);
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
      <p className="hint">Sürükleyerek taşıyın, köşelerden orantılı boyutlandırın. Ok tuşları 1 pt, Shift+ok 10 pt taşır.</p>
    </>
  );
}
