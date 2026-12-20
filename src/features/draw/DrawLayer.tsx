import { useEffect, useRef, useState } from "react";
import { engine } from "../../engine-instance";
import type { InkObj } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";

type Pt = [number, number];

/** Çiz modunda: kalemle sürükleyerek çiz; silgi aracıyla bir çizgiye tıklayıp sil. */
export function DrawLayer({ page }: { page: number }) {
  const { zoom, version, drawColor, drawWidth, drawTool, set } = useStore();
  const [inks, setInks] = useState<InkObj[]>([]);
  const [live, setLive] = useState<Pt[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const pts = useRef<Pt[]>([]);

  useEffect(() => {
    let dead = false;
    void engine.getInks(page).then((i) => !dead && setInks(i));
    return () => {
      dead = true;
    };
  }, [page, version]);

  const at = (e: { clientX: number; clientY: number }): Pt => {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom];
  };
  const bump = async () => {
    set({ version: useStore.getState().version + 1 });
    await refreshHistory();
  };

  const erase = async (p: Pt) => {
    // en üstteki (son eklenen) çizgiyi, noktaları arasındaki parçalara yakınlığa göre bul
    for (const ink of [...inks].reverse()) {
      const tol = ink.width / 2 + 4;
      for (const s of ink.strokes)
        for (let i = 0; i < s.length; i++) {
          const a = s[i], b = s[i + 1] ?? s[i];
          const dx = b[0] - a[0], dy = b[1] - a[1];
          const l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2));
          if (Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy)) <= tol) {
            await engine.deleteInk(page, ink.index);
            return bump();
          }
        }
    }
  };

  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    const p = at(e);
    if (drawTool === "erase") return void erase(p);
    pts.current = [p];
    setLive([p]);
    const move = (ev: PointerEvent) => {
      const q = at(ev);
      const last = pts.current[pts.current.length - 1];
      if (Math.hypot(q[0] - last[0], q[1] - last[1]) < 1.2) return; // seyrelt
      pts.current.push(q);
      setLive([...pts.current]);
    };
    const up = async () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const stroke = pts.current;
      pts.current = [];
      setLive([]);
      if (stroke.length) {
        await engine.addInk(page, [stroke], drawColor, drawWidth);
        await bump();
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const css = `rgb(${drawColor.map((v) => Math.round(v * 255)).join(",")})`;
  return (
    <div ref={ref} className="dlayer" data-testid="dlayer" data-count={inks.length} style={{ cursor: drawTool === "erase" ? "pointer" : "crosshair" }} onPointerDown={down}>
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        {live.length > 0 && <polyline data-testid="livestroke" fill="none" stroke={css} strokeWidth={drawWidth * zoom} strokeLinecap="round" strokeLinejoin="round" points={live.map((p) => `${p[0] * zoom},${p[1] * zoom}`).join(" ")} />}
      </svg>
    </div>
  );
}
