import { useEffect } from "react";
import { Check, Eraser, Layers, MousePointer2, X } from "lucide-react";
import { engine } from "../../engine-instance";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";

export function FormPanel() {
  const { formInfo, formTool, version, readOnly, set } = useStore();
  useEffect(() => {
    let dead = false;
    void engine.getFormInfo().then((i) => !dead && set({ formInfo: i }));
    return () => {
      dead = true;
    };
  }, [version, set]);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      set({ version: useStore.getState().version + 1, notice: { kind: "info", text: ok } });
      await refreshHistory();
    } catch (e) {
      console.error(e);
      set({ notice: { kind: "error", text: "İşlem yapılamadı." } });
    }
  };
  const none = !!formInfo && formInfo.fields === 0;
  return (
    <>
      <h3>Formu Doldur</h3>
      {formInfo?.xfa && <p className="hint" data-testid="form-xfa">Bu form XFA biçiminde; bu sürümde doldurulamaz, yalnızca görüntülenir. Alanlar yerine ✓ / ✗ işaretini kullanabilirsiniz.</p>}
      {none && !formInfo?.xfa && <p className="hint" data-testid="form-none">Bu belgede doldurulabilir alan yok (düz bir form olabilir). ✓ / ✗ işaretleriyle ya da "Metin Ekle" ile üstüne yazabilirsiniz.</p>}
      {formInfo && formInfo.fields > 0 && <p className="hint" data-testid="form-count">Bu formda {formInfo.fields} doldurulabilir alan var. Tab tuşu alanlar arasında sırayla gezdirir; değer alandan çıkınca PDF'e işlenir.</p>}
      {!!formInfo?.signatures && <p className="hint" data-testid="form-sig">Belgede {formInfo.signatures} imza alanı var; bunlar yalnızca görüntülenir. İmzanızı "İmza" düğmesiyle ekleyebilirsiniz.</p>}
      <div className="annot-tools">
        <button className={formTool === "fill" ? "on" : ""} data-testid="ft-fill" onClick={() => set({ formTool: "fill" })}><MousePointer2 size={15} /> Alan doldur</button>
        <button className={formTool === "check" ? "on" : ""} data-testid="ft-check" onClick={() => set({ formTool: "check" })}><Check size={15} /> ✓ İşaret</button>
        <button className={formTool === "cross" ? "on" : ""} data-testid="ft-cross" onClick={() => set({ formTool: "cross" })}><X size={15} /> ✗ İşaret</button>
      </div>
      {formTool !== "fill" && <p className="hint">Sayfada işaretin geleceği yere tıklayın.</p>}
      <div className="annot-tools">
        <button data-testid="form-clear" disabled={readOnly || !formInfo?.fields || formInfo.xfa} onClick={() => { if (window.confirm("Tüm alanlar boşaltılsın mı? (Geri alınabilir)")) void run(() => engine.clearForm(), "Form temizlendi."); }}><Eraser size={15} /> Formu temizle</button>
        <button data-testid="form-flatten" disabled={readOnly || !formInfo?.fields || formInfo.xfa} onClick={() => { if (window.confirm("Form alanları sayfaya işlensin mi? Sonrasında alanlar düzenlenemez (geri alınabilir).")) void run(() => engine.flattenForm(), "Form düzleştirildi."); }}><Layers size={15} /> Formu düzleştir</button>
      </div>
    </>
  );
}
