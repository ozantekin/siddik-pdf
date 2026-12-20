import { Highlighter, Strikethrough, Trash2, Underline } from "lucide-react";
import type { MarkupType, RGB } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { deleteMarkup } from "./actions";

const COLORS: { name: string; c: RGB }[] = [
  { name: "Sarı", c: [1, 0.92, 0.2] },
  { name: "Yeşil", c: [0.45, 0.85, 0.4] },
  { name: "Pembe", c: [1, 0.55, 0.75] },
  { name: "Mavi", c: [0.45, 0.75, 1] },
  { name: "Turuncu", c: [1, 0.65, 0.2] },
  { name: "Kırmızı", c: [0.9, 0.1, 0.1] },
];
const TYPES: { t: MarkupType; label: string; icon: React.ReactNode }[] = [
  { t: "Highlight", label: "Vurgula", icon: <Highlighter size={16} /> },
  { t: "Underline", label: "Altını çiz", icon: <Underline size={16} /> },
  { t: "StrikeOut", label: "Üstünü çiz", icon: <Strikethrough size={16} /> },
];
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;

export function MarkupPanel() {
  const { markupType, markupColor, selection, set } = useStore();
  return (
    <>
      <h3>Vurgula</h3>
      <div className="row">
        {TYPES.map((x) => (
          <button key={x.t} title={x.label} className={markupType === x.t ? "on" : ""} data-testid={`mt-${x.t}`} onClick={() => set({ markupType: x.t })}>{x.icon}</button>
        ))}
      </div>
      <div className="swatches">
        {COLORS.map((x) => (
          <button key={x.name} title={x.name} data-testid={`mc-${x.name}`} className={"sw" + (markupColor === x.c || css(markupColor) === css(x.c) ? " on" : "")} style={{ background: css(x.c) }} onClick={() => set({ markupColor: x.c })} />
        ))}
      </div>
      <button disabled={selection?.kind !== "markup"} onClick={() => void deleteMarkup()}><Trash2 size={15} /> Seçili işareti sil</button>
      <p className="hint">Metnin üzerinden sürükleyerek işaretleyin. Bir işarete tıklayıp Delete ile silebilirsiniz.</p>
    </>
  );
}
