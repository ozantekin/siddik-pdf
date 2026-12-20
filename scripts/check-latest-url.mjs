// Kullanım: node scripts/check-latest-url.mjs <url> <sürüm> <sahip/depo>  → HTTP 200 + geçerli JSON + doğru sürüm
import { validateLatest } from "./updater-lib.mjs";
const [url, version, repo] = process.argv.slice(2);
let last = "";
for (let i = 0; i < 8; i++) {
  try {
    const r = await fetch(url, { redirect: "follow" });
    if (r.status === 200) {
      const errs = validateLatest(await r.json(), { version, repo });
      if (!errs.length) { console.log("OK ", url); process.exit(0); }
      last = errs.join("; ");
    } else last = `HTTP ${r.status}`;
  } catch (e) { last = String(e); }
  await new Promise((r) => setTimeout(r, 10000));
}
console.error("HATA", url, last);
process.exit(1);
