import { useRef, useState } from "react";
import type { ImageObj } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { transformSelected } from "./actions";

type Drag = { kind: "move" | "resize"; sx: number; sy: number; corner?: [number, number]; ax?: number; ay?: number; dx: number; dy: number; s: number };

/** Seçilebilir görsel: sürükleyerek taşı, köşelerden orantılı boyutlandır. */
export function ImageBox({ img, page }: { img: ImageObj; page: number }) {
  const { zoom, selection, set } = useStore();
  const selected = selection?.kind === "image" && selection.page === page && selection.index === img.index;
  const [drag, setDrag] = useState<Drag | null>(null);
  const ref = useRef<Drag | null>(null);
  const [x0, y0, x1, y1] = img.bbox;
  const w = x1 - x0;
  const h = y1 - y0;

  const start = (e: React.PointerEvent, kind: Drag["kind"], corner?: [number, number]) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    set({ selection: { kind: "image", page, index: img.index, bbox: img.bbox } });
    // yeniden boyutlandırmada sabit kalan köşe (karşı köşe)
    const ax = corner ? (corner[0] === 0 ? x1 : x0) : 0;
    const ay = corner ? (corner[1] === 0 ? y1 : y0) : 0;
    ref.current = { kind, sx: e.clientX, sy: e.clientY, corner, ax, ay, dx: 0, dy: 0, s: 1 };
    setDrag(ref.current);
    // Bırakma olayı hangi öğede biterse bitsin sürüklemeyi sonlandır (Windows/WebView2 dahil).
    const finish = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      end();
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };
  const move = (e: { clientX: number; clientY: number }) => {
    const d = ref.current;
    if (!d) return;
    if (import.meta.env.DEV) console.log("MOVE", d.kind, e.clientX, e.clientY, d.sx, d.sy);
    const dx = (e.clientX - d.sx) / zoom;
    const dy = (e.clientY - d.sy) / zoom;
    let s = 1;
    if (d.kind === "resize" && d.corner) {
      const nw = Math.abs((d.corner[0] === 0 ? x0 + dx : x1 + dx) - d.ax!);
      const nh = Math.abs((d.corner[1] === 0 ? y0 + dy : y1 + dy) - d.ay!);
      s = Math.max(0.05, Math.max(nw / w, nh / h));
    }
    ref.current = { ...d, dx, dy, s };
    setDrag(ref.current);
  };
  function end() {
    const d = ref.current;
    ref.current = null;
    setDrag(null);
    if (!d) return;
    if (import.meta.env.DEV) console.log("DRAGEND", JSON.stringify({ k: d.kind, dx: d.dx, dy: d.dy, s: d.s, ax: d.ax, ay: d.ay, bbox: img.bbox, zoom }));
    if (d.kind === "move" && (Math.abs(d.dx) > 0.5 || Math.abs(d.dy) > 0.5)) void transformSelected([1, 0, 0, 1, d.dx, d.dy]);
    else if (d.kind === "resize" && Math.abs(d.s - 1) > 0.01) void transformSelected([d.s, 0, 0, d.s, d.ax! * (1 - d.s), d.ay! * (1 - d.s)]);
  }

  // canlı önizleme
  let L = x0, T = y0, W = w, H = h;
  if (drag?.kind === "move") { L += drag.dx; T += drag.dy; }
  if (drag?.kind === "resize") {
    W = w * drag.s; H = h * drag.s;
    L = drag.corner![0] === 0 ? drag.ax! - W : drag.ax!;
    T = drag.corner![1] === 0 ? drag.ay! - H : drag.ay!;
  }
  const corners: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1]];
  return (
    <div
      className={"imgbox" + (selected ? " sel" : "")}
      data-testid="imgbox"
      style={{ left: L * zoom, top: T * zoom, width: W * zoom, height: H * zoom }}
      onPointerDown={(e) => start(e, "move")}
      onPointerUp={end}
      onClick={(e) => e.stopPropagation()}
    >
      {selected && corners.map(([cx, cy]) => (
        <span key={`${cx}${cy}`} className="handle" style={{ left: cx ? "100%" : 0, top: cy ? "100%" : 0, cursor: cx === cy ? "nwse-resize" : "nesw-resize" }}
          onPointerDown={(e) => start(e, "resize", [cx, cy])} />
      ))}
    </div>
  );
}
