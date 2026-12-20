// Üçüncü taraf lisans bildirimlerini üretir ve lisans izin listesini denetler.
//   node scripts/notices.mjs          → public/THIRD_PARTY_NOTICES.txt (build sırasında çalışır)
//   node scripts/notices.mjs --check  → yalnızca denetim; izin listesi dışı lisansta çıkış kodu 1
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const ALLOWED = new Set([
  "MIT", "MIT-0", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "MPL-2.0", "OFL-1.1", "Zlib", "0BSD", "CC0-1.0",
  "Unicode-3.0", "Unicode-DFS-2016", "Unlicense", "AGPL-3.0", "AGPL-3.0-only", "AGPL-3.0-or-later", "BlueOak-1.0.0", "Python-2.0",
]);

/** SPDX ifadesini değerlendirir: OR → biri izinliyse yeter; AND → hepsi izinli olmalı; "WITH istisna" yok sayılır. */
export function isAllowed(expr, allowed = ALLOWED) {
  const norm = expr.replace(/\//g, " OR ").replace(/\s+/g, " ").trim();
  const parse = (s) => {
    s = s.trim();
    if (s.startsWith("(") && s.endsWith(")") && balanced(s.slice(1, -1))) return parse(s.slice(1, -1));
    const split = (op) => { let d = 0; const parts = []; let cur = ""; for (const tok of s.split(" ")) { if (tok === "(") d++; if (tok.includes("(")) d += (tok.match(/\(/g) || []).length; if (tok.includes(")")) d -= (tok.match(/\)/g) || []).length; if (tok === op && d === 0) { parts.push(cur.trim()); cur = ""; } else cur += tok + " "; } parts.push(cur.trim()); return parts; };
    const ors = split("OR");
    if (ors.length > 1) return ors.some(parse);
    const ands = split("AND");
    if (ands.length > 1) return ands.every(parse);
    return allowed.has(s.replace(/\s+WITH\s+.*/, "").replace(/\+$/, ""));
  };
  const balanced = (x) => { let d = 0; for (const c of x) { if (c === "(") d++; if (c === ")" && --d < 0) return false; } return d === 0; };
  return parse(norm);
}

const LICENSE_FILE = /^(licen[sc]e|licen[sc]e[-_.].*|copying.*|notice.*|unlicense.*)$/i;
const readLicenseFiles = (dir) => { try { return fs.readdirSync(dir).filter((f) => LICENSE_FILE.test(f) && fs.statSync(path.join(dir, f)).isFile()).map((f) => fs.readFileSync(path.join(dir, f), "utf8")); } catch { return []; } };

function npmPackages() {
  const out = execFileSync(process.execPath, ["node_modules/license-checker-rseidelsohn/bin/license-checker-rseidelsohn.js", "--production", "--json"], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "ignore"] });
  const self = JSON.parse(fs.readFileSync("package.json", "utf8"));
  return Object.entries(JSON.parse(out)).filter(([k]) => !k.startsWith(`${self.name}@`)).map(([k, v]) => ({ name: k, license: String(v.licenses).replace(/^\(|\)$/g, ""), url: v.repository ?? v.url ?? "", texts: v.licenseFile && fs.existsSync(v.licenseFile) ? [fs.readFileSync(v.licenseFile, "utf8")] : [] }));
}

function rustPackages() {
  let meta;
  try { meta = JSON.parse(execFileSync("cargo", ["metadata", "--format-version", "1", "--manifest-path", "src-tauri/Cargo.toml"], { encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] })); }
  catch { return null; }
  return meta.packages.filter((p) => p.source).map((p) => ({ name: `${p.name}@${p.version}`, license: p.license ?? "BELİRSİZ", url: p.repository ?? "", texts: readLicenseFiles(path.dirname(p.manifest_path)) }));
}

export function build({ check = false } = {}) {
  const npm = npmPackages();
  const rust = rustPackages();
  const bad = [...npm.map((p) => ({ ...p, eco: "npm" })), ...(rust ?? []).map((p) => ({ ...p, eco: "cargo" }))].filter((p) => !isAllowed(p.license));
  if (!rust) console.warn("UYARI: cargo bulunamadı, Rust bağımlılıkları denetlenmedi/eklenmedi.");
  if (bad.length) {
    console.error("İzin listesi dışı lisanslar:\n" + bad.map((p) => `  ${p.eco}: ${p.name} → ${p.license}`).join("\n"));
    console.error("\nBu bağımlılığı eklemeden önce geliştiriciye sorun (scripts/notices.mjs içindeki ALLOWED listesi).");
    process.exit(1);
  }
  if (check) { console.log(`Lisans denetimi tamam: ${npm.length} npm, ${rust?.length ?? "?"} Rust paketi.`); return; }

  const groups = new Map(); // metin özeti → { text, pkgs }
  for (const p of [...npm, ...(rust ?? [])]) for (const t of p.texts) { const h = crypto.createHash("sha1").update(t.trim()).digest("hex"); if (!groups.has(h)) groups.set(h, { text: t.trim(), pkgs: [] }); groups.get(h).pkgs.push(p.name); }
  const fonts = fs.readFileSync("src/pdf-engine/fonts/FONT-LICENSES.txt", "utf8");
  const list = (arr) => arr.sort((a, b) => a.name.localeCompare(b.name)).map((p) => `  ${p.name} — ${p.license}${p.url ? ` — ${p.url}` : ""}`).join("\n");
  const sections = [
    "SIDDIK PDF — ÜÇÜNCÜ TARAF YAZILIM BİLDİRİMLERİ\n\nSıddık PDF, AGPL-3.0 lisanslı özgür yazılımdır. Kaynak kod: https://github.com/ozantekin/siddik-pdf\nAşağıdaki bileşenler kendi lisanslarıyla kullanılmaktadır.",
    "== Başlıca bileşenler ==\n  MuPDF.js (PDF motoru, WASM) — AGPL-3.0-or-later — https://mupdf.com\n  tesseract.js / tesseract.js-core (OCR) — Apache-2.0 — https://github.com/naptha/tesseract.js\n  Tesseract Türkçe eğitim verisi (tessdata_best) — Apache-2.0 — https://github.com/tesseract-ocr/tessdata_best\n  Tauri — MIT OR Apache-2.0 — https://tauri.app",
    "== Yazı tipleri ==\n" + fonts,
    `== npm paketleri (${npm.length}) ==\n${list(npm)}`,
    rust ? `== Rust paketleri (${rust.length}) ==\n${list(rust)}` : "",
    "== Lisans metinleri ==\n" + [...groups.values()].map((g, i) => `--- [${i + 1}] Şu paketler için geçerli: ${g.pkgs.sort().slice(0, 40).join(", ")}${g.pkgs.length > 40 ? ` … (+${g.pkgs.length - 40})` : ""}\n\n${g.text}`).join("\n\n"),
  ].filter(Boolean);
  fs.mkdirSync("public", { recursive: true });
  fs.writeFileSync("public/THIRD_PARTY_NOTICES.txt", sections.join("\n\n") + "\n");
  console.log(`THIRD_PARTY_NOTICES.txt yazıldı (${npm.length} npm, ${rust?.length ?? 0} Rust paketi, ${groups.size} farklı lisans metni).`);
}

if (import.meta.url === new URL(`file://${process.argv[1]}`).href || process.argv[1]?.endsWith("notices.mjs")) build({ check: process.argv.includes("--check") });
