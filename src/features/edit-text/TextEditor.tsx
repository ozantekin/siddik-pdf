import { useEffect, useRef } from "react";
import { useStore } from "../../store";
import { cancelEdit, commitEdit } from "./actions";

const FAMILY = { sans: "'Liberation Sans', Arial, sans-serif", serif: "'Liberation Serif', 'Times New Roman', serif", mono: "'Liberation Mono', 'Courier New', monospace", carlito: "Carlito, Calibri, 'Segoe UI', sans-serif", caladea: "Caladea, Cambria, Georgia, serif" };

export function TextEditor() {
  const { editing, zoom, set } = useStore();
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => ta.current?.focus(), []);
  if (!editing) return null;
  const { block, at, style, text } = editing;
  const x = block ? block.bbox[0] : at!.x;
  const y = block ? block.bbox[1] : at!.y;
  const w = block ? block.bbox[2] - block.bbox[0] : 300;
  const h = block ? block.bbox[3] - block.bbox[1] : style.size * 1.6;
  const c = style.color.map((v) => Math.round(v * 255)).join(",");
  return (
    <textarea
      ref={ta}
      className="editor"
      spellCheck={false}
      value={text}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => set({ editing: { ...editing, text: e.target.value } })}
      onKeyDown={(e) => {
        if (e.key === "Escape") cancelEdit();
        else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void commitEdit();
        e.stopPropagation();
      }}
      style={{
        left: x * zoom - 2,
        top: y * zoom - 2,
        width: w * zoom + 8,
        minHeight: h * zoom + 4,
        fontSize: style.size * zoom,
        lineHeight: style.lineHeight,
        fontFamily: FAMILY[style.fontKey],
        fontWeight: style.bold ? 700 : 400,
        fontStyle: style.italic ? "italic" : "normal",
        textAlign: style.align === "justify" ? "justify" : style.align,
        color: `rgb(${c})`,
      }}
    />
  );
}
