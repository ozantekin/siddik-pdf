// Kullanım: node scripts/make-latest-json.mjs <sürüm> <sahip/depo> <klasör>
// <klasör> içindeki .sig dosyalarından latest.json üretir ve doğrular.
import fs from "node:fs";
import path from "node:path";
import { notesFor } from "./version-lib.mjs";
import { buildLatest, validateLatest } from "./updater-lib.mjs";

const [version, repo, dir] = process.argv.slice(2);
const sig = (f) => fs.readFileSync(path.join(dir, f), "utf8");
const notes = (notesFor(fs.readFileSync("CHANGELOG.md", "utf8"), version) || "Bu sürümde iç iyileştirmeler yapıldı.").replace(/^#+\s.*$/gm, "").trim();
const j = buildLatest({ version, notes, repo, sigs: { mac: sig(`SiddikPDF-${version}-Mac.app.tar.gz.sig`), windows: sig(`SiddikPDF-${version}-Windows.exe.sig`) } });
const errs = validateLatest(j, { version, repo });
if (errs.length) { console.error("latest.json geçersiz:\n- " + errs.join("\n- ")); process.exit(1); }
fs.writeFileSync(path.join(dir, "latest.json"), JSON.stringify(j, null, 2) + "\n");
console.log("latest.json yazıldı:", j.version);
