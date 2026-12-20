import { useEffect, useState } from "react";
import { engine } from "../../engine-instance";
import type { FormField } from "../../pdf-engine/text-model";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";

/** Form Doldur modunda sayfa üstünde gerçek giriş kutuları gösterir; değer PDF alanına yazılır. */
export function FormLayer({ page }: { page: number }) {
  const { zoom, version, set } = useStore();
  const [data, setData] = useState<{ fields: FormField[]; ver: number }>({ fields: [], ver: -1 });
  const fields = data.fields;

  useEffect(() => {
    let dead = false;
    void engine.getFormFields(page).then((f) => !dead && setData({ fields: f, ver: version }));
    return () => {
      dead = true;
    };
  }, [page, version]);

  const commit = async (f: FormField, v: string | boolean) => {
    try {
      await engine.setFormValue(page, f.index, v);
      set({ version: useStore.getState().version + 1 });
      await refreshHistory();
    } catch (e) {
      console.error(e);
      set({ notice: { kind: "error", text: "Alan değeri yazılamadı." } });
    }
  };

  return (
    <div className="flayer" data-testid="flayer">
      {fields.map((f) => {
        const [x0, y0, x1, y1] = f.rect;
        const st = { left: x0 * zoom, top: y0 * zoom, width: (x1 - x0) * zoom, height: (y1 - y0) * zoom, fontSize: Math.max(11, Math.min((y1 - y0) * zoom * 0.62, 18)) };
        const key = `${f.index}-${data.ver}`;
        const common = { "data-testid": `f-${f.name}`, disabled: f.readOnly, style: st, className: "ffield" } as const;
        if (f.kind === "checkbox" || f.kind === "radio")
          return (
            <input key={key} {...common} type="checkbox" className="ffield fcheck" aria-label={f.name} defaultChecked={f.checked} onChange={(e) => void commit(f, e.target.checked)} />
          );
        if (f.kind === "combo" || f.kind === "list")
          return (
            <select key={key} {...common} defaultValue={f.value} onChange={(e) => void commit(f, e.target.value)}>
              {f.options.map((o) => <option key={o}>{o}</option>)}
            </select>
          );
        return f.multiline ? (
          <textarea key={key} {...common} defaultValue={f.value} maxLength={f.maxLen || undefined} onBlur={(e) => e.target.value !== f.value && void commit(f, e.target.value)} />
        ) : (
          <input key={key} {...common} type="text" defaultValue={f.value} maxLength={f.maxLen || undefined} onBlur={(e) => e.target.value !== f.value && void commit(f, e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />
        );
      })}
    </div>
  );
}
