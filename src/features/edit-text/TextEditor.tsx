import { useEffect, useRef } from "react";
import { useStore } from "../../store";
import { cancelEdit, commitEdit } from "./actions";
import { commandFor } from "../../shortcuts";
import { saveFile } from "../../file-ops";

export const FAMILY = { sans: "'Liberation Sans', Arial, sans-serif", serif: "'Liberation Serif', 'Times New Roman', serif", mono: "'Liberation Mono', 'Courier New', monospace", carlito: "Carlito, Calibri, 'Segoe UI', sans-serif", caladea: "Caladea, Cambria, Georgia, serif" };

let ctx: CanvasRenderingContext2D | null = null;
export function measure(line: string, font: string): number {
  ctx ??= document.createElement("canvas").getContext("2d");
  if (!ctx) return 0;
  ctx.font = font;
  return ctx.measureText(line).width;
}

export function TextEditor() {
  const { editing, zoom, set } = useStore();
  const ta = useRef<HTMLTextAreaElement>(null);
  // İmleç yazının sonunda açılır: kullanıcı devamını yazabilir ya da silebilir.
  useEffect(() => {
    const el = ta.current;
    el?.focus();
    el?.setSelectionRange(el.value.length, el.value.length);
  }, []);
  if (!editing) return null;
  const { block, at, style, text } = editing;
  const x = block ? block.bbox[0] : at!.x;
  const y = block ? block.bbox[1] : at!.y;
  const w = block ? block.bbox[2] - block.bbox[0] : 300;
  const h = block ? block.bbox[3] - block.bbox[1] : style.size * 1.6;
  const c = style.color.map((v) => Math.round(v * 255)).join(",");
  // Kutu yazıyla birlikte genişler; yazı, PDF'te bölünmeyeceği yerden bölünmüş gibi görünmez.
  const font = `${style.italic ? "italic " : ""}${style.bold ? 700 : 400} ${style.size * zoom}px ${FAMILY[style.fontKey]}`;
  const textW = Math.max(0, ...text.split("\n").map((l) => measure(l, font)));
  return (
    <textarea
      ref={ta}
      className="editor"
      spellCheck={false}
      wrap="off"
      rows={text.split("\n").length}
      data-testid="text-editor"
      value={text}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => set({ editing: { ...editing, text: e.target.value } })}
      onKeyDown={(e) => {
        if (e.key === "Escape") cancelEdit();
        else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void commitEdit();
        else {
          const cmd = commandFor(e.nativeEvent);
          if (cmd === "save" || cmd === "saveAs") {
            e.preventDefault();
            void saveFile(cmd === "saveAs");
          }
        }
        e.stopPropagation();
      }}
      style={{
        left: x * zoom - 2,
        top: y * zoom - 2,
        width: Math.max(w * zoom, textW) + 10,
        height: text.split("\n").length * style.size * zoom * style.lineHeight + 4,
        whiteSpace: "pre",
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
