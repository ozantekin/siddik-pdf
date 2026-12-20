import { Eraser, Pencil } from "lucide-react";
import type { RGB } from "../../pdf-engine/text-model";
import { useStore } from "../../store";

const COLORS: { name: string; c: RGB }[] = [
  { name: "Siyah", c: [0, 0, 0] },
  { name: "Kırmızı", c: [0.9, 0.1, 0.1] },
  { name: "Mavi", c: [0.1, 0.3, 0.85] },
  { name: "Yeşil", c: [0.1, 0.6, 0.2] },
  { name: "Turuncu", c: [1, 0.55, 0.1] },
  { name: "Mor", c: [0.55, 0.2, 0.8] },
];
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;

export function DrawPanel() {
  const { drawColor, drawWidth, drawTool, set } = useStore();
  return (
    <>
      <h3>Çiz</h3>
      <div className="row">
        <button title="Kalem" className={drawTool === "pen" ? "on" : ""} data-testid="tool-pen" onClick={() => set({ drawTool: "pen" })}><Pencil size={16} /></button>
        <button title="Silgi: çizgiye tıklayıp siler" className={drawTool === "erase" ? "on" : ""} data-testid="tool-erase" onClick={() => set({ drawTool: "erase" })}><Eraser size={16} /></button>
      </div>
      <div className="swatches">
        {COLORS.map((x) => (
          <button key={x.name} title={x.name} data-testid={`dc-${x.name}`} className={"sw" + (css(drawColor) === css(x.c) ? " on" : "")} style={{ background: css(x.c) }} onClick={() => set({ drawColor: x.c, drawTool: "pen" })} />
        ))}
      </div>
      <label style={{ display: "block", fontSize: 13 }}>Kalınlık: {drawWidth} pt
        <input type="range" min={1} max={14} value={drawWidth} data-testid="dwidth" onChange={(e) => set({ drawWidth: +e.target.value })} style={{ width: "100%" }} />
      </label>
      <p className="hint">Sayfada sürükleyerek çizin. Her çizgi ayrı geri alınır. Silgiyle çizginin üstüne tıklayın.</p>
    </>
  );
}
