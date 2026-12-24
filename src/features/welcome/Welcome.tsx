import { FilePlus2, FolderOpen } from "lucide-react";
import { useState } from "react";
import { openDialog, openRecent } from "../../file-ops";
import { loadRecent } from "../../platform/fs";
import { baseName } from "../../platform/platform";
import { useStore } from "../../store";
import { t } from "../../i18n";

const TOUR_KEY = "siddik.tour.v1";

/** Tanıtım daha önce gösterildi mi? Otomasyon (test) altında hiç otomatik gösterilmez. */
export const tourSeen = (): boolean => {
  try { return localStorage.getItem(TOUR_KEY) === "1" || navigator.webdriver === true; } catch { return true; }
};
const markTourSeen = () => { try { localStorage.setItem(TOUR_KEY, "1"); } catch { /* yok say */ } };

/** Belge yokken gösterilen karşılama ekranı. */
export function Welcome() {
  const notice = useStore((s) => s.notice);
  const recent = loadRecent().slice(0, 5);
  return (
    <div className="empty welcome">
      <FilePlus2 size={48} />
      <h2>Tekin PDF</h2>
      <button className="primary big" data-testid="welcome-open" onClick={() => void openDialog()}><FolderOpen size={18} /> PDF Aç</button>
      <p>{t("empty")}</p>
      {notice && <p className={"notice " + notice.kind} role={notice.kind === "error" ? "alert" : "status"}>{notice.text}</p>}
      {recent.length > 0 && (
        <div className="recent" data-testid="welcome-recent">
          <h3>Son açılanlar</h3>
          {recent.map((p) => <button key={p} onClick={() => void openRecent(p)} title={p}>{baseName(p)}</button>)}
        </div>
      )}
    </div>
  );
}

const STEPS: { title: string; text: string }[] = [
  { title: "1. PDF'i açın", text: "Üstteki “Aç” düğmesine basın veya dosyayı pencereye sürükleyip bırakın. Son açtığınız dosyalar bu ekranda görünür." },
  { title: "2. Yazıyı düzenleyin", text: "“Metni Düzenle”ye basın, düzeltmek istediğiniz yazıya tıklayın ve yazın; boş yere tıklayınca değişiklik uygulanır. (Yazıya çift tıklamak da düzenlemeyi açar.) Yanlış yaptıysanız “Geri Al” düğmesi her zaman yanınızda." },
  { title: "3. Kaydedin", text: "“Kaydet”e basın. İlk kayıtta dosyanızın bir yedeği ayrıca saklanır; belgeniz asla sessizce bozulmaz." },
  { title: "4. Takılırsanız", text: "“Yardım” menüsünde “Sorun Bildir” var. Bu tanıtımı istediğiniz zaman “Yardım → Tanıtımı Tekrar Göster” ile açabilirsiniz." },
];

export function Tour() {
  const open = useStore((s) => s.tourOpen);
  const set = useStore((s) => s.set);
  const [i, setI] = useState(0);
  if (!open) return null;
  const close = () => { markTourSeen(); setI(0); set({ tourOpen: false }); };
  const last = i === STEPS.length - 1;
  return (
    <div className="modal" role="dialog" aria-label="Tanıtım" data-testid="tour">
      <div className="dlg tour">
        <h3>{STEPS[i].title}</h3>
        <p>{STEPS[i].text}</p>
        <div className="dots" aria-hidden>{STEPS.map((_, k) => <span key={k} className={k === i ? "on" : ""} />)}</div>
        <div className="row">
          <button onClick={close} data-testid="tour-skip">Atla</button>
          <span style={{ flex: 1 }} />
          {i > 0 && <button onClick={() => setI(i - 1)}>Geri</button>}
          <button className="primary" data-testid="tour-next" onClick={() => (last ? close() : setI(i + 1))}>{last ? "Başla" : "İleri"}</button>
        </div>
      </div>
    </div>
  );
}
