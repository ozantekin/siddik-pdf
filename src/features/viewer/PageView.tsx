import { useEffect, useRef, useState } from "react";
import { engine } from "../../engine-instance";
import { useStore } from "../../store";
import type { ImageObj, TextBlock } from "../../pdf-engine/text-model";
import { ImageBox } from "../edit-image/ImageBox";
import { TextEditor } from "../edit-text/TextEditor";
import { DrawLayer } from "../draw/DrawLayer";
import { NoteLayer } from "../notes/NoteLayer";
import { FormLayer } from "../form/FormLayer";
import { MarkupLayer } from "../annotate/MarkupLayer";
import { placeSignature } from "../signature/actions";
import { startEdit } from "../edit-text/actions";

const GAP = 12;
export const PAGE_GAP = GAP;

export function PageView({ index, width, height }: { index: number; width: number; height: number }) {
  const { zoom, version, mode, editing, hits, hitIndex, selection, set } = useStore();
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState<string>();
  const [blocks, setBlocks] = useState<TextBlock[]>([]);
  const [images, setImages] = useState<ImageObj[]>([]);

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
    if (!visible || mode !== "edit-text") {
      setBlocks([]);
      setImages([]);
      return;
    }
    let dead = false;
    void engine.getTextBlocks(index).then((b) => !dead && setBlocks(b));
    void engine.getImages(index).then((im) => !dead && setImages(im));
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
      style={{ width: width * zoom, height: height * zoom, marginBottom: GAP, cursor: mode === "add-text" ? "text" : mode === "place-signature" ? "crosshair" : "default" }}
      onClick={(e) => {
        if (mode === "edit-text") set({ selection: null });
        if (mode === "place-signature") {
          const r0 = ref.current!.getBoundingClientRect();
          void placeSignature(index, (e.clientX - r0.left) / zoom, (e.clientY - r0.top) / zoom);
          return;
        }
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
          const isSel = selection?.kind === "text" && selection.block.id === b.id;
          return (
            <div
              key={b.id}
              className={"block" + (isSel ? " sel" : "") + (b.locked ? " locked" : "")}
              title={b.locked ?? "Seçmek için tıklayın, düzenlemek için çift tıklayın"}
              style={{ left: b.bbox[0] * zoom - 2, top: b.bbox[1] * zoom - 2, width: (b.bbox[2] - b.bbox[0]) * zoom + 4, height: (b.bbox[3] - b.bbox[1]) * zoom + 4 }}
              onClick={(e) => {
                e.stopPropagation();
                set({ selection: { kind: "text", page: index, block: b } });
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                set({ selection: null });
                void startEdit(index, b);
              }}
            />
          );
        })}
      {mode === "edit-text" && images.map((im) => <ImageBox key={im.id} img={im} page={index} />)}
      {mode === "draw" && <DrawLayer page={index} />}
      {mode === "note" && <NoteLayer page={index} />}
      {mode === "form" && <FormLayer page={index} />}
      {mode === "markup" && <MarkupLayer page={index} />}
      {editing?.page === index && <TextEditor />}
    </div>
  );
}
