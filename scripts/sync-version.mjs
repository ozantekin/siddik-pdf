// package.json sürümünü src-tauri/Cargo.toml ve Cargo.lock'a yazar (tek kaynak: package.json).
// tauri.conf.json zaten "../package.json" okur.
import fs from "node:fs";
import { pathToFileURL } from "node:url";
export function syncVersion(root = ".") {
  const v = JSON.parse(fs.readFileSync(`${root}/package.json`, "utf8")).version;
  const toml = `${root}/src-tauri/Cargo.toml`;
  fs.writeFileSync(toml, fs.readFileSync(toml, "utf8").replace(/^version = ".*"$/m, `version = "${v}"`));
  const lock = `${root}/src-tauri/Cargo.lock`;
  if (fs.existsSync(lock)) fs.writeFileSync(lock, fs.readFileSync(lock, "utf8").replace(/(name = "app"\nversion = )".*"/, `$1"${v}"`));
  return v;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) console.log(`Sürüm eşitlendi: ${syncVersion()}`);
