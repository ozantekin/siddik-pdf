// Kullanım: npm run release:patch | release:minor | release:major | release:beta
import { execSync } from "node:child_process";
import fs from "node:fs";
import readline from "node:readline/promises";
import { bump, hasEntries, isPrerelease, releaseChangelog, unreleasedBody } from "./version-lib.mjs";
import { syncVersion } from "./sync-version.mjs";

const kind = process.argv[2];
const sh = (c) => execSync(c, { encoding: "utf8" }).trim();
const fail = (m) => { console.error(`\n✗ ${m}\n`); process.exit(1); };

if (!["patch", "minor", "major", "beta"].includes(kind)) fail("Kullanım: npm run release:patch | release:minor | release:major | release:beta");
if (!process.stdin.isTTY) fail("Bu komut onay sorar; bir terminalde çalıştırın.");

if (sh("git rev-parse --abbrev-ref HEAD") !== "main") fail("Sürüm yalnızca 'main' dalından çıkarılır. Önce: git switch main");
if (sh("git status --porcelain")) fail("Kaydedilmemiş değişiklikler var. Önce hepsini commit'leyin (git status ile bakın).");
try { sh("git fetch origin main"); } catch { fail("GitHub'a ulaşılamadı (internet?)."); }
if (sh("git rev-parse HEAD") !== sh("git rev-parse origin/main")) fail("Yerel 'main' GitHub'dakiyle aynı değil. Önce git pull / git push yapın.");

const md = fs.readFileSync("CHANGELOG.md", "utf8");
if (!hasEntries(unreleasedBody(md))) fail("CHANGELOG.md içindeki '## [Yayınlanmamış]' bölümü boş. Bu sürümde neler değiştiğini madde madde yazın, sonra tekrar deneyin.");

const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));
const next = bump(pkg.version, kind);
const tag = `v${next}`;
if (sh(`git tag -l ${tag}`)) fail(`${tag} etiketi zaten var.`);

console.log(`\nSürüm: ${pkg.version} → ${next}${isPrerelease(next) ? "  (deneme sürümü: 'en son' bağlantılarını etkilemez)" : ""}`);
console.log("\nSürüm notları:\n" + unreleasedBody(md).split("\n").map((l) => "  " + l).join("\n"));

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
let ans = "h";
try { ans = (await rl.question(`\n${tag} yayınlanacak. Devam edilsin mi? (e/h) `)).trim().toLowerCase(); } catch { /* girdi kapandı = hayır */ }
rl.close();
if (ans !== "e") {
  console.log("\nVazgeçildi. Hiçbir değişiklik yapılmadı.\n");
  process.exit(0);
}
pkg.version = next;
fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
if (fs.existsSync("package-lock.json")) {
  const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
  lock.version = next;
  if (lock.packages?.[""]) lock.packages[""].version = next;
  fs.writeFileSync("package-lock.json", JSON.stringify(lock, null, 2) + "\n");
}
syncVersion();
if (!isPrerelease(next)) fs.writeFileSync("CHANGELOG.md", releaseChangelog(md, next, new Date().toISOString().slice(0, 10)));

sh("git add -A");
sh(`git commit -m "chore(release): ${tag}"`);
sh(`git tag -a ${tag} -m "Sıddık PDF ${next}"`);
sh(`git push origin main ${tag}`);
const url = sh("git remote get-url origin").replace(/^git@github.com:/, "https://github.com/").replace(/\.git$/, "");
console.log(`\n✓ ${tag} gönderildi. Derleme birkaç dakika sürer, buradan izleyin:\n  ${url}/actions\n  Bitince: ${url}/releases\n`);
