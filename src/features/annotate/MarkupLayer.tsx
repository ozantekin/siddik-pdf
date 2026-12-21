import { useEffect, useRef, useState } from "react";
import { engine } from "../../engine-instance";
import type { CommentObj, ShapeKind } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { addFreeText, addMarkup, addShape, moveComment, replaceScanned } from "./actions";

type Drag = { x0: number; y0: number; x1: number; y1: number };

/** İşaretleme katmanı: araca göre metin işaretler, şekil/metin kutusu çizer; var olan işaretlemeyi seçer ve taşır. */
export function MarkupLayer({ page }: { page: number }) {
  const { zoom, version, selection, annotTool, set } = useStore();
  const [marks, setMarks] = useState<CommentObj[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [move, setMove] = useState<{ index: number; dx: number; dy: number } | null>(null);
  const [ft, setFt] = useState<{ rect: [number, number, number, number]; text: string; scan?: boolean } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const cur = useRef<Drag | null>(null);

  useEffect(() => {
    let dead = false;
    void engine.listPageComments(page).then((m) => !dead && setMarks(m));
    return () => {
      dead = true;
    };
  }, [page, version]);

  const pt = (e: { clientX: number; clientY: number }): [number, number] => {
    const r = ref.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom];
  };

  const down = (e: React.PointerEvent) => {
    if (annotTool === "select") return void set({ selection: null });
    if (ft) return;
    e.preventDefault();
    const [x, y] = pt(e);
    cur.current = { x0: x, y0: y, x1: x, y1: y };
    setDrag(cur.current);
    set({ selection: null });
    const mv = (ev: PointerEvent) => {
      const [mx, my] = pt(ev);
      cur.current = { ...cur.current!, x1: mx, y1: my };
      setDrag(cur.current);
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const d = cur.current;
      cur.current = null;
      setDrag(null);
      if (!d || Math.hypot(d.x1 - d.x0, d.y1 - d.y0) <= 3) return;
      if (annotTool === "text") void addMarkup(page, [d.x0, d.y0], [d.x1, d.y1]);
      else if (annotTool === "scan") setFt({ rect: [Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.max(d.x0, d.x1), Math.max(d.y0, d.y1)], text: "", scan: true });
      else if (annotTool === "FreeText") setFt({ rect: [Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.max(d.x0 + 60, d.x1), Math.max(d.y0 + 20, d.y1)], text: "" });
      else void addShape(page, annotTool as ShapeKind, [d.x0, d.y0], [d.x1, d.y1]);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const pick = (m: CommentObj, e: React.PointerEvent) => {
    e.stopPropagation();
    set({ selection: { kind: "markup", page, index: m.index } });
    if (!m.movable) return;
    const [x0, y0] = pt(e);
    let last = { dx: 0, dy: 0 };
    const mv = (ev: PointerEvent) => {
      const [x, y] = pt(ev);
      last = { dx: x - x0, dy: y - y0 };
      if (Math.hypot(last.dx, last.dy) * zoom > 3) setMove({ index: m.index, ...last });
    };
    const up = () => {
      window.removeEventListener("pointermove", mv);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      setMove(null);
      if (Math.hypot(last.dx, last.dy) * zoom > 3) void moveComment(page, m.index, last.dx, last.dy);
    };
    window.addEventListener("pointermove", mv);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const commitFt = () => {
    if (ft?.text.trim()) void (ft.scan ? replaceScanned(page, ft.rect, ft.text) : addFreeText(page, ft.rect, ft.text));
    setFt(null);
  };

  const cursor = annotTool === "select" ? "default" : annotTool === "text" ? "text" : "crosshair";
  return (
    <div ref={ref} className="mlayer" data-testid="mlayer" style={{ cursor }} onPointerDown={down}>
      {marks.map((m) => {
        const sel = selection?.kind === "markup" && selection.index === m.index && selection.page === page;
        const mv = move?.index === m.index ? move : null;
        const [x0, y0, x1, y1] = m.rect;
        return (
          <div
            key={m.index}
            className={"mark" + (sel ? " sel" : "") + (m.movable ? " movable" : "")}
            data-testid="mark"
            data-type={m.type}
            title={m.author ? `${m.author}${m.contents ? ": " + m.contents : ""}` : m.contents || undefined}
            style={{ left: (x0 + (mv?.dx ?? 0)) * zoom, top: (y0 + (mv?.dy ?? 0)) * zoom, width: Math.max(6, (x1 - x0) * zoom), height: Math.max(6, (y1 - y0) * zoom) }}
            onPointerDown={(e) => pick(m, e)}
          />
        );
      })}
      {drag && (annotTool === "Line" || annotTool === "Arrow") && (
        <svg className="mdrag-line" width="100%" height="100%">
          <line x1={drag.x0 * zoom} y1={drag.y0 * zoom} x2={drag.x1 * zoom} y2={drag.y1 * zoom} stroke="#1a73e8" strokeWidth={2} strokeDasharray="4 3" />
        </svg>
      )}
      {drag && annotTool !== "Line" && annotTool !== "Arrow" && (
        <div className="mdrag" style={{ left: Math.min(drag.x0, drag.x1) * zoom, top: Math.min(drag.y0, drag.y1) * zoom, width: Math.abs(drag.x1 - drag.x0) * zoom, height: Math.abs(drag.y1 - drag.y0) * zoom, borderRadius: annotTool === "Circle" ? "50%" : 0 }} />
      )}
      {ft && (
        <textarea
          autoFocus
          className="ftbox"
          data-testid={ft.scan ? "scan-input" : "ft-input"}
          placeholder={ft.scan ? "Yeni metni yazın" : "Yorumunuzu yazın"}
          value={ft.text}
          style={{ left: ft.rect[0] * zoom, top: ft.rect[1] * zoom, width: (ft.rect[2] - ft.rect[0]) * zoom, height: (ft.rect[3] - ft.rect[1]) * zoom }}
          onPointerDown={(e) => e.stopPropagation()}
          onChange={(e) => setFt({ ...ft, text: e.target.value })}
          onBlur={commitFt}
          onKeyDown={(e) => {
            if (e.key === "Escape") setFt(null);
            else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commitFt();
          }}
        />
      )}
    </div>
  );
}
