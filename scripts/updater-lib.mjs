// Güncelleme bildirimi (latest.json) üretimi ve doğrulaması. Saf işlevler: tests/updater-manifest.test.ts
const SEMVER = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
export const PLATFORMS = ["darwin-aarch64", "darwin-x86_64", "windows-x86_64"];
export const ALLOWED_HOSTS = ["github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com"];

export function buildLatest({ version, notes, repo, sigs, now = new Date() }) {
  const base = `https://github.com/${repo}/releases/download/v${version}`;
  const mac = { signature: sigs.mac.trim(), url: `${base}/SiddikPDF-${version}-Mac.app.tar.gz` };
  const win = { signature: sigs.windows.trim(), url: `${base}/SiddikPDF-${version}-Windows.exe` };
  return {
    version,
    notes: String(notes).replace(/\s+\n/g, "\n").trim().slice(0, 1200),
    pub_date: now.toISOString(),
    platforms: { "darwin-aarch64": mac, "darwin-x86_64": mac, "windows-x86_64": win },
  };
}

/** Hata listesi döndürür; boşsa geçerlidir. */
export function validateLatest(j, { version, repo } = {}) {
  const errs = [];
  if (!j || typeof j !== "object") return ["JSON nesnesi değil"];
  if (typeof j.version !== "string" || !SEMVER.test(j.version)) errs.push("version geçersiz");
  if (version && j.version !== version) errs.push(`version ${j.version}, beklenen ${version}`);
  if (typeof j.pub_date !== "string" || Number.isNaN(Date.parse(j.pub_date))) errs.push("pub_date geçersiz");
  if (typeof j.notes !== "string") errs.push("notes yok");
  for (const p of PLATFORMS) {
    const e = j.platforms?.[p];
    if (!e) { errs.push(`${p} eksik`); continue; }
    if (typeof e.signature !== "string" || e.signature.length < 40) errs.push(`${p}: imza eksik/kısa`);
    try {
      const u = new URL(e.url);
      if (u.protocol !== "https:" || !ALLOWED_HOSTS.includes(u.hostname)) errs.push(`${p}: izinsiz adres ${u.hostname}`);
      if (repo && !u.pathname.startsWith(`/${repo}/releases/download/v${j.version}/`)) errs.push(`${p}: adres bu sürüme/depoya ait değil`);
    } catch { errs.push(`${p}: url geçersiz`); }
  }
  return errs;
}
