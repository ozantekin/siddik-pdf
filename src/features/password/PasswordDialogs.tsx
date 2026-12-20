import { useState } from "react";
import { Lock, X } from "lucide-react";
import { engine } from "../../engine-instance";
import { openData } from "../../file-ops";
import { useStore } from "../../store";

/** Parolalı PDF açılırken parolayı sorar. */
export function OpenPasswordDialog() {
  const { passwordPrompt, set } = useStore();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  if (!passwordPrompt) return null;
  const close = () => { setPw(""); set({ passwordPrompt: null }); };
  const submit = async () => {
    setBusy(true);
    const ok = await openData(passwordPrompt.file, passwordPrompt.recovered, pw);
    setBusy(false);
    if (ok) setPw("");
  };
  return (
    <div className="modal">
      <form className="dlg" style={{ width: 420 }} role="dialog" aria-label="Parola gerekli" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div className="dhead"><h3><Lock size={16} /> Parola gerekli</h3><button type="button" onClick={close} title="Vazgeç"><X size={16} /></button></div>
        <p className="hint">“{passwordPrompt.file.name}” parola ile korunuyor.</p>
        <input autoFocus type="password" data-testid="open-pw" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Parola" style={{ width: "100%", padding: 7, boxSizing: "border-box" }} />
        {passwordPrompt.wrong && <p className="err" role="alert">Parola yanlış. Büyük/küçük harfe ve Türkçe karakterlere dikkat edin.</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" onClick={close}>Vazgeç</button>
          <button className="primary" type="submit" data-testid="open-pw-ok" disabled={busy || !pw}>Aç</button>
        </div>
      </form>
    </div>
  );
}

/** Belgeye parola koyar / değiştirir / kaldırır (kaydederken uygulanır). */
export function ProtectDialog() {
  const { protectDialog, protectedDoc, set } = useStore();
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [err, setErr] = useState("");
  if (!protectDialog) return null;
  const close = () => { setA(""); setB(""); setErr(""); set({ protectDialog: false }); };
  const apply = async (pw: string | null) => {
    if (pw !== null) {
      if (!pw) return setErr("Parola boş olamaz.");
      if (/[,=]/.test(pw)) return setErr("Parola virgül (,) ve eşittir (=) içeremez.");
      if (pw !== b) return setErr("İki parola aynı değil.");
    }
    try {
      await engine.setPassword(pw);
      set({ protectedDoc: pw !== null, dirty: true, notice: { kind: "info", text: pw === null ? "Parola koruması kaldırıldı. Kaydedince uygulanır." : "Parola belirlendi. Kaydedince uygulanır." } });
      close();
    } catch (e) {
      console.error(e);
      setErr("Parola ayarlanamadı.");
    }
  };
  return (
    <div className="modal" onClick={close}>
      <form className="dlg" style={{ width: 440 }} role="dialog" aria-label="Parola koruması" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void apply(a); }}>
        <div className="dhead"><h3><Lock size={16} /> Parola koruması</h3><button type="button" onClick={close} title="Kapat"><X size={16} /></button></div>
        <p className="hint">{protectedDoc ? "Bu belge parolalı. Parolayı değiştirebilir veya kaldırabilirsiniz." : "Parola koyduğunuzda belge AES-256 ile şifrelenir; parola olmadan açılamaz."} <b>Parolayı unutursanız belge kurtarılamaz.</b></p>
        <div className="form">
          <label>Yeni parola <input data-testid="pw-new" type="password" value={a} onChange={(e) => setA(e.target.value)} /></label>
          <label>Tekrar <input data-testid="pw-again" type="password" value={b} onChange={(e) => setB(e.target.value)} /></label>
        </div>
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" onClick={close}>Vazgeç</button>
          {protectedDoc && <button type="button" data-testid="pw-remove" onClick={() => void apply(null)}>Korumayı kaldır</button>}
          <button className="primary" type="submit" data-testid="pw-apply">{protectedDoc ? "Parolayı değiştir" : "Parola koy"}</button>
        </div>
        <p className="hint">Not: Parola kaydedilene kadar dosyaya yazılmaz. Geri al bu işlemi kapsamaz.</p>
      </form>
    </div>
  );
}
