import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { PdfEngine } from "./engine";
import { ALL_PERMS } from "./text-model";

const loader = async (f: string) => new Uint8Array(fs.readFileSync(`src/pdf-engine/fonts/${f}`));
const fresh = () => {
  const e = new PdfEngine(loader);
  e.open(new Uint8Array(fs.readFileSync("tests/fixtures/standard14.pdf")));
  return e;
};
const reopen = (bytes: Uint8Array, pw?: string) => {
  const e = new PdfEngine(loader);
  const info = e.open(bytes, pw);
  return { e, info };
};
const noEdit = { ...ALL_PERMS, edit: false, annotate: false };

describe("parola ve izinler", () => {
  it("yalnızca açma parolası: parolasız açılmaz, doğru parolayla açılır", () => {
    const e = fresh();
    e.setProtection({ userPassword: "açar", ownerPassword: "açar", perms: ALL_PERMS });
    const out = e.save();
    expect(() => reopen(out)).toThrow();
    expect(() => reopen(out, "yanlış")).toThrow();
    const { e: e2, info } = reopen(out, "açar");
    expect(info.readOnly).toBe(false);
    expect(e2.getProtection().hasUserPassword).toBe(true);
  });
  it("yalnızca sahip parolası + izin kısıtı: parolasız açılır ama düzenlenemez", () => {
    const e = fresh();
    e.setProtection({ userPassword: "", ownerPassword: "sahip1", perms: noEdit });
    const out = e.save();
    const { e: e2, info } = reopen(out);
    expect(info.readOnly).toBe(true);
    expect(info.canPrint).toBe(true);
    const p = e2.getProtection();
    expect(p.restricted).toBe(true);
    expect(p.perms.edit).toBe(false);
    expect(p.canChange).toBe(false);
  });
  it("kısıtlı belge sahip parolası olmadan açıldığında koruma kaldırılamaz/değiştirilemez (izin aşılmaz)", () => {
    const e = fresh();
    e.setProtection({ userPassword: "", ownerPassword: "sahip1", perms: noEdit });
    const { e: e2 } = reopen(e.save());
    expect(() => e2.setProtection(null)).toThrow(/sahip parolası/);
    expect(() => e2.setPassword("x")).toThrow();
    expect(e2.isProtected()).toBe(true);
  });
  it("sahip parolasıyla açılınca değiştirilebilir ve kaldırılabilir; özgün izinler okunur", () => {
    const e = fresh();
    e.setProtection({ userPassword: "kul", ownerPassword: "sahip1", perms: noEdit });
    const out = e.save();
    const { e: eo, info } = reopen(out, "sahip1");
    expect(info.readOnly).toBe(false);
    expect(eo.getProtection().perms.edit).toBe(false); // özgün /P korunur
    expect(eo.getProtection().canChange).toBe(true);
    eo.setProtection(null);
    const plain = eo.save();
    const { e: e3 } = reopen(plain);
    expect(e3.isProtected()).toBe(false);
  });
  it("kullanıcı parolasıyla açılan kısıtlı belge yeniden kaydedilince kısıtlar sürer", () => {
    const e = fresh();
    e.setProtection({ userPassword: "kul", ownerPassword: "sahip1", perms: noEdit });
    const { e: e2 } = reopen(e.save(), "kul");
    const again = e2.save(); // değişiklik yok; yalnızca yeniden kaydet
    const { e: e3, info } = reopen(again, "kul");
    expect(info.readOnly).toBe(true);
    expect(e3.getProtection().perms.copy).toBe(true);
    expect(e3.getProtection().perms.edit).toBe(false);
  });
  it("doğrulama: boş koruma, sahip parolasız kısıt, yasak karakter reddedilir", () => {
    const e = fresh();
    expect(() => e.setProtection({ userPassword: "", ownerPassword: "", perms: ALL_PERMS })).toThrow();
    expect(() => e.setProtection({ userPassword: "", ownerPassword: "", perms: noEdit })).toThrow(/sahip parolası/);
    expect(() => e.setProtection({ userPassword: "a,b", ownerPassword: "x", perms: noEdit })).toThrow();
    expect(e.isProtected()).toBe(false);
  });
  it("izin: yazdırma/kopyalama kapalı kaydedilir", () => {
    const e = fresh();
    e.setProtection({ userPassword: "", ownerPassword: "s1", perms: { ...ALL_PERMS, print: false, copy: false } });
    const { info, e: e2 } = reopen(e.save());
    expect(info.canPrint).toBe(false);
    expect(e2.getProtection().perms.copy).toBe(false);
    expect(info.readOnly).toBe(false);
  });
});
