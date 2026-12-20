import { useEffect, useRef, useState } from "react";
import { engine } from "../../engine-instance";
import type { MarkupObj } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { addMarkup } from "./actions";

/** Vurgula modunda sayfanın üstündeki katman: metin üzerinde sürükleyerek işaretle, mevcut işareti seçip sil. */
export function MarkupLayer({ page }: { page: number }) {
  const { zoom, version, selection, set } = useStore();
  const [marks, setMarks] = useState<MarkupObj[]>([]);
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const cur = useRef<typeof drag>(null);

  useEffect(() => {
    let dead = false;
    void engine.getMarkups(page).then((m) => !dead && setMarks(m));
    return () => {
      dead = true;
    };
  }, [page, version]);

  const pt = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom];
  };

  const down = (e: React.PointerEvent) => {
    e.preventDefault();
    const [x, y] = pt(e);
    cur.current = { x0: x, y0: y, x1: x, y1: y };
    setDrag(cur.current);
    set({ selection: null });
    const move = (ev: PointerEvent) => {
      const [mx, my] = pt(ev);
      cur.current = { ...cur.current!, x1: mx, y1: my };
      setDrag(cur.current);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const d = cur.current;
      cur.current = null;
      setDrag(null);
      if (d && Math.hypot(d.x1 - d.x0, d.y1 - d.y0) > 3) void addMarkup(page, [d.x0, d.y0], [d.x1, d.y1]);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return (
    <div ref={ref} className="mlayer" data-testid="mlayer" onPointerDown={down}>
      {marks.map((m) =>
        m.rects.map((r, i) => (
          <div
            key={`${m.index}-${i}`}
            className={"mark" + (selection?.kind === "markup" && selection.index === m.index && selection.page === page ? " sel" : "")}
            data-testid="mark"
            style={{ left: r[0] * zoom, top: r[1] * zoom, width: (r[2] - r[0]) * zoom, height: (r[3] - r[1]) * zoom }}
            onPointerDown={(e) => {
              e.stopPropagation();
              set({ selection: { kind: "markup", page, index: m.index } });
            }}
          />
        )),
      )}
      {drag && <div className="mdrag" style={{ left: Math.min(drag.x0, drag.x1) * zoom, top: Math.min(drag.y0, drag.y1) * zoom, width: Math.abs(drag.x1 - drag.x0) * zoom, height: Math.abs(drag.y1 - drag.y0) * zoom }} />}
    </div>
  );
}
