import { useEffect, useRef, useState } from "react";
import { engine } from "../../engine-instance";
import { useStore } from "../../store";
import type { TextBlock } from "../../pdf-engine/text-model";
import { TextEditor } from "../edit-text/TextEditor";
import { startEdit } from "../edit-text/actions";

const GAP = 12;
export const PAGE_GAP = GAP;

export function PageView({ index, width, height }: { index: number; width: number; height: number }) {
  const { zoom, version, mode, editing, hits, hitIndex } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState<string>();
  const [blocks, setBlocks] = useState<TextBlock[]>([]);

  useEffect(() => {
    const el = ref.current!;
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: "600px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) {
      setUrl(undefined);
      return;
    }
    let dead = false;
    const scale = Math.min(zoom * (window.devicePixelRatio || 1), 4);
    void engine.renderPage(index, scale).then((png) => {
      if (dead) return;
      const u = URL.createObjectURL(new Blob([png as BlobPart], { type: "image/png" }));
      setUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return u;
      });
    });
    return () => {
      dead = true;
    };
  }, [visible, zoom, version, index]);

  useEffect(() => {
    if (!visible || mode !== "edit-text") return setBlocks([]);
    let dead = false;
    void engine.getTextBlocks(index).then((b) => !dead && setBlocks(b));
    return () => {
      dead = true;
    };
  }, [visible, mode, version, index]);

  const pageHits = hits.find((h) => h.page === index);
  const activeHit = hits[hitIndex]?.page === index ? hits[hitIndex] : null;

  return (
    <div
      ref={ref}
      data-page={index}
      className="page"
      style={{ width: width * zoom, height: height * zoom, marginBottom: GAP, cursor: mode === "add-text" ? "text" : "default" }}
      onClick={(e) => {
        if (mode !== "add-text") return;
        const r = ref.current!.getBoundingClientRect();
        void startEdit(index, null, { x: (e.clientX - r.left) / zoom, y: (e.clientY - r.top) / zoom });
      }}
    >
      {url && <img src={url} alt={`Sayfa ${index + 1}`} draggable={false} style={{ width: "100%", height: "100%" }} />}
      {pageHits?.rects.map((r, i) => (
        <div key={i} className="hit" style={{ left: r[0] * zoom, top: r[1] * zoom, width: (r[2] - r[0]) * zoom, height: (r[3] - r[1]) * zoom, outline: activeHit && activeHit.rects[0] === r && hits[hitIndex].rects.indexOf(r) >= 0 ? "2px solid #e67e00" : undefined }} />
      ))}
      {mode === "edit-text" &&
        blocks.map((b) => {
          if (editing?.block?.id === b.id) return null;
          return (
            <div
              key={b.id}
              className="block"
              title="Düzenlemek için tıklayın"
              style={{ left: b.bbox[0] * zoom - 2, top: b.bbox[1] * zoom - 2, width: (b.bbox[2] - b.bbox[0]) * zoom + 4, height: (b.bbox[3] - b.bbox[1]) * zoom + 4 }}
              onClick={(e) => {
                e.stopPropagation();
                void startEdit(index, b);
              }}
            />
          );
        })}
      {editing?.page === index && <TextEditor />}
    </div>
  );
}
