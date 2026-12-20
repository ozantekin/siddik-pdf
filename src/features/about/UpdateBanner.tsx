import { X } from "lucide-react";
import { useStore } from "../../store";
import { installAndRestart, later, releaseUrl, saveThenUpdate, updateNow } from "../../updater";
import { openExternal } from "./AboutDialog";

export function UpdateBanner() {
  const { update, set } = useStore();
  if (!update) return null;
  const close = () => set({ update: null });
  const news = (v: string) => <button onClick={() => void openExternal(releaseUrl(v))}>Neler yeni?</button>;
  return (
    <div className="crash-banner update-banner" role="status" data-testid="update-banner" style={{ background: "#eaf3ff", borderColor: "#8db4e8" }}>
      {update.state === "available" && (update.misplaced
        ? <><span>Yeni sürüm hazır ({update.info.version}). Güncelleyebilmek için lütfen uygulamayı <b>Uygulamalar</b> klasörüne taşıyın.</span>{news(update.info.version)}<button onClick={later}>Sonra</button></>
        : <><span>Yeni sürüm hazır ({update.info.version}).</span>{news(update.info.version)}<button className="primary" data-testid="update-now" onClick={() => void updateNow()}>Şimdi Güncelle</button><button data-testid="update-later" onClick={later}>Sonra</button></>)}
      {update.state === "dirty" && <><span>Kaydedilmemiş değişiklikleriniz var. Önce kaydedilsin mi?</span><button className="primary" data-testid="update-save" onClick={() => void saveThenUpdate()}>Kaydet ve Güncelle</button><button onClick={close}>Vazgeç</button></>}
      {update.state === "downloading" && <span data-testid="update-progress">Güncelleme indiriliyor… {update.total ? Math.round((update.done / update.total) * 100) + "%" : ""}</span>}
      {update.state === "ready" && <><span>Sürüm {update.info.version} indirildi ve doğrulandı.</span><button className="primary" data-testid="update-restart" onClick={() => void installAndRestart()}>Yeniden Başlat ve Kur</button><button onClick={later}>Sonra</button></>}
      {update.state === "error" && <><span data-testid="update-error">{update.message}</span><button onClick={close}><X size={14} /></button></>}
      {update.state === "justUpdated" && <><span>{update.version} sürümüne güncellendi.</span>{news(update.version)}<button onClick={close}><X size={14} /></button></>}
    </div>
  );
}
