import { useEffect, useState } from "react";
import { ALL_PERMS, type PermSet, type ProtectionInfo } from "../../pdf-engine/text-model";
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

/** Belgeye açma parolası ve/veya sahip parolası + izin kısıtları koyar, değiştirir, kaldırır (kaydederken uygulanır). */
export function ProtectDialog() {
  const { protectDialog, set } = useStore();
  const [info, setInfo] = useState<ProtectionInfo | null>(null);
  const [useUser, setUseUser] = useState(true);
  const [user, setUser] = useState("");
  const [user2, setUser2] = useState("");
  const [restrict, setRestrict] = useState(false);
  const [owner, setOwner] = useState("");
  const [owner2, setOwner2] = useState("");
  const [perms, setPerms] = useState<PermSet>({ ...ALL_PERMS });
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!protectDialog) return;
    setErr("");
    void engine.getProtection().then((i) => {
      setInfo(i);
      setPerms(i.protected ? i.perms : { ...ALL_PERMS });
      setRestrict(i.restricted);
      setUseUser(i.protected ? i.hasUserPassword : true);
    });
  }, [protectDialog]);
  if (!protectDialog || !info) return null;
  const close = () => { setUser(""); setUser2(""); setOwner(""); setOwner2(""); setErr(""); set({ protectDialog: false }); };
  const locked = info.protected && !info.canChange;
  const done = (text: string, prot: boolean) => { set({ protectedDoc: prot, dirty: true, notice: { kind: "info", text } }); close(); };
  const apply = async () => {
    const eff = restrict ? perms : { ...ALL_PERMS };
    if (useUser) {
      if (!user) return setErr("Açma parolası boş olamaz.");
      if (user !== user2) return setErr("Açma parolaları aynı değil.");
    }
    if (restrict) {
      if (Object.values(eff).every(Boolean)) return setErr("En az bir izni kapatın ya da kısıtlamayı kaldırın.");
      if (!owner) return setErr("İzinleri kısıtlamak için sahip parolası gerekir.");
      if (owner !== owner2) return setErr("Sahip parolaları aynı değil.");
      if (useUser && owner === user) return setErr("Sahip parolası açma parolasından farklı olmalı; yoksa kısıtlar parolayı bilen herkes için kalkar.");
    }
    if (!useUser && !restrict) return setErr("Bir açma parolası belirleyin ya da izinleri kısıtlayın.");
    try {
      await engine.setProtection({ userPassword: useUser ? user : "", ownerPassword: restrict ? owner : user, perms: eff });
      done("Koruma belirlendi. Kaydedince uygulanır.", true);
    } catch (e) {
      console.error(e);
      setErr(e instanceof Error && e.message ? e.message : "Koruma ayarlanamadı.");
    }
  };
  const remove = async () => {
    try {
      await engine.setProtection(null);
      done("Koruma kaldırıldı. Kaydedince uygulanır.", false);
    } catch (e) {
      console.error(e);
      setErr(e instanceof Error && e.message ? e.message : "Koruma kaldırılamadı.");
    }
  };
  const P: [keyof PermSet, string][] = [["print", "Yazdırma"], ["copy", "Metin/görsel kopyalama"], ["edit", "Düzenleme"], ["annotate", "Not ve işaretleme"], ["fillForms", "Form doldurma"]];
  return (
    <div className="modal" onClick={close}>
      <form className="dlg" style={{ width: 480 }} role="dialog" aria-label="Parola koruması" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); void apply(); }}>
        <div className="dhead"><h3><Lock size={16} /> Parola koruması</h3><button type="button" onClick={close} title="Kapat"><X size={16} /></button></div>
        {locked ? (
          <p className="hint" data-testid="pw-locked">Bu belgenin izinleri kısıtlı ve bunları yalnızca belgenin sahibi değiştirebilir. Dosyayı <b>sahip parolasıyla</b> açarsanız burada değiştirebilir veya kaldırabilirsiniz. Sıddık PDF izin kısıtlarını aşmaz.</p>
        ) : (
          <>
            <p className="hint">{info.protected ? "Bu belge korumalı; aşağıdan değiştirebilir veya kaldırabilirsiniz." : "Koruma, belge AES-256 ile şifrelenerek kaydedilirken uygulanır."} <b>Parolayı unutursanız belge kurtarılamaz.</b></p>
            <label className="chk"><input data-testid="pw-use-user" type="checkbox" checked={useUser} onChange={(e) => setUseUser(e.target.checked)} /> Açmak için parola iste</label>
            {useUser && (
              <div className="form">
                <label>Açma parolası <input data-testid="pw-new" type="password" value={user} onChange={(e) => setUser(e.target.value)} /></label>
                <label>Tekrar <input data-testid="pw-again" type="password" value={user2} onChange={(e) => setUser2(e.target.value)} /></label>
              </div>
            )}
            <label className="chk"><input data-testid="pw-restrict" type="checkbox" checked={restrict} onChange={(e) => setRestrict(e.target.checked)} /> İzinleri kısıtla (sahip parolasıyla)</label>
            {restrict && (
              <div className="form">
                <div className="row" style={{ flexWrap: "wrap" }}>
                  {P.map(([k, l]) => <label key={k} className="chk"><input data-testid={`perm-${k}`} type="checkbox" checked={perms[k]} onChange={(e) => setPerms({ ...perms, [k]: e.target.checked })} /> {l} serbest</label>)}
                </div>
                <label>Sahip parolası <input data-testid="pw-owner" type="password" value={owner} onChange={(e) => setOwner(e.target.value)} /></label>
                <label>Tekrar <input data-testid="pw-owner2" type="password" value={owner2} onChange={(e) => setOwner2(e.target.value)} /></label>
                <p className="hint">Dikkat: izin kısıtları, kurallara uyan programlarca (Acrobat, tarayıcılar) uygulanır; gerçek gizlilik için açma parolası kullanın.</p>
              </div>
            )}
          </>
        )}
        {err && <p className="err" role="alert">{err}</p>}
        <div className="row" style={{ marginTop: 10 }}>
          <button type="button" onClick={close}>Vazgeç</button>
          {info.protected && !locked && <button type="button" data-testid="pw-remove" onClick={() => void remove()}>Korumayı kaldır</button>}
          {!locked && <button className="primary" type="submit" data-testid="pw-apply">{info.protected ? "Korumayı güncelle" : "Koru"}</button>}
        </div>
        <p className="hint">Not: Koruma kaydedilene kadar dosyaya yazılmaz. Geri al bu işlemi kapsamaz.</p>
      </form>
    </div>
  );
}
