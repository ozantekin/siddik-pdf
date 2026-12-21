import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useStore } from "../../store";
import { isTauri } from "../../platform/platform";
import { getSettings, saveSettings } from "../../settings";
import { runCommand } from "../../commands";

export const REPO_URL = "https://github.com/ozantekin/siddik-pdf";

async function appVersion(): Promise<string> {
  if (!isTauri()) return "geliştirme";
  return (await import("@tauri-apps/api/app")).getVersion();
}
/** Ön sürüm (beta): 1.2.0-beta.1 gibi. */
export const isPre = (v: string) => /-/.test(v);
export { appVersion };

export async function openExternal(url: string): Promise<void> {
  if (isTauri()) await (await import("@tauri-apps/api/core")).invoke("open_url", { url });
  else window.open(url, "_blank", "noopener");
}

export function AboutDialog() {
  const { aboutDialog, set } = useStore();
  const [ver, setVer] = useState("");
  const [notices, setNotices] = useState<string | null>(null);
  useEffect(() => { if (aboutDialog) void appVersion().then(setVer); else setNotices(null); }, [aboutDialog]);
  if (!aboutDialog) return null;
  const close = () => set({ aboutDialog: false });
  const showLicenses = async () => {
    try {
      const r = await fetch("/THIRD_PARTY_NOTICES.txt");
      const txt = await r.text();
      setNotices(r.ok && !txt.trimStart().startsWith("<") ? txt : "Lisan bildirimleri bu sürümde bulunamadı.");
    } catch { setNotices("Lisans bildirimleri okunamadı."); }
  };
  return (
    <div className="modal" onClick={close}>
      <div className="dlg" style={{ width: notices ? 640 : 440 }} role="dialog" aria-label="Hakkında" onClick={(e) => e.stopPropagation()}>
        <div className="dhead"><h3>{notices ? "Açık Kaynak Lisansları" : "Sıddık PDF Hakkında"}</h3><button onClick={close} title="Kapat"><X size={16} /></button></div>
        {notices ? (
          <>
            <pre className="notices" data-testid="notices">{notices}</pre>
            <div className="dfoot"><button onClick={() => setNotices(null)}>Geri</button></div>
          </>
        ) : (
          <div style={{ textAlign: "center" }}>
            <img src="/favicon.svg" alt="" width={64} height={64} />
            <h2 style={{ margin: "8px 0 0" }}>Sıddık PDF</h2>
            <p data-testid="about-version">Sürüm {ver}{isPre(ver) && <span data-testid="about-beta"> · Test sürümü</span>}</p>
            <p>PDF'deki yazıları düzenleyen, ücretsiz ve çevrimdışı çalışan program.</p>
            <p><small>Bu program ücretsiz ve açık kaynaklıdır (AGPL-3.0).<br /><a href={REPO_URL} onClick={(e) => { e.preventDefault(); void openExternal(REPO_URL); }}>{REPO_URL.replace("https://", "")}</a></small></p>
            <div className="dfoot" style={{ justifyContent: "center" }}>
              <button onClick={() => { close(); void runCommand("checkUpdate", "menu"); }} data-testid="about-update">Güncellemeleri Denetle</button>
              <button onClick={() => void showLicenses()} data-testid="about-licenses">Açık Kaynak Lisansları</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function SettingsDialog() {
  const { settingsDialog, set } = useStore();
  const [auto, setAuto] = useState(true);
  useEffect(() => { if (settingsDialog) setAuto(getSettings().autoUpdateCheck); }, [settingsDialog]);
  if (!settingsDialog) return null;
  const close = () => set({ settingsDialog: false });
  return (
    <div className="modal" onClick={close}>
      <div className="dlg" style={{ width: 460 }} role="dialog" aria-label="Ayarlar" onClick={(e) => e.stopPropagation()}>
        <div className="dhead"><h3>Ayarlar</h3><button onClick={close} title="Kapat"><X size={16} /></button></div>
        <label style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <input type="checkbox" checked={auto} data-testid="set-autoupdate" onChange={(e) => { setAuto(e.target.checked); saveSettings({ autoUpdateCheck: e.target.checked }); }} />
          <span>Güncellemeleri otomatik denetle<br /><small>Program yalnızca yeni sürüm olup olmadığına bakmak için internete bağlanır; belgeleriniz ve bilgileriniz hiçbir yere gönderilmez.</small></span>
        </label>
        <div className="dfoot"><button className="primary" onClick={close}>Tamam</button></div>
      </div>
    </div>
  );
}
