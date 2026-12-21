/** Gizlilik koruması: gerçek kullanıcı belgeleri, sorun paketleri ve özel test dosyaları git'e girmesin. */
import { execFileSync } from "node:child_process";

const BLOCK = [
  /^tests\/private(\/|-fixtures\/)/i, // yerel gerçek PDF'ler
  /(^|\/)private-fixtures\//i,
  /(^|\/)(Tekin|Siddik)PDF-Sorun-[^/]*\.zip$/i, // "Sorun Bildir" paketleri
  /(^|\/)Overall\.pdf$/i,
];

/** Verilen yol listesinde yasak olanları döndürür. */
export function findLeaks(paths) {
  return paths.map((p) => p.replace(/\\/g, "/")).filter((p) => BLOCK.some((re) => re.test(p)));
}

function list(args) {
  return execFileSync("git", args, { encoding: "utf8" }).split("\n").map((s) => s.trim()).filter(Boolean);
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith("private-guard.mjs")) {
  const staged = process.argv.includes("--staged");
  const files = staged ? list(["diff", "--cached", "--name-only", "--diff-filter=AM"]) : list(["ls-files"]);
  const bad = findLeaks(files);
  if (bad.length) {
    console.error("GİZLİLİK KORUMASI: Bu dosyalar git'e girmemeli (gerçek kullanıcı belgesi veya sorun paketi):");
    for (const b of bad) console.error("  - " + b);
    console.error("Çözüm: git rm --cached <dosya> ve dosyayı tests/private-fixtures/ altında (git'e girmeyen klasör) tutun.");
    process.exit(1);
  }
  console.log(`Gizlilik koruması tamam (${files.length} dosya tarandı).`);
}
