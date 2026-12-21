/** `npm install` sonrası: git kancalarını (.githooks) etkinleştirir. Git yoksa sessizce geçer. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
try {
  if (fs.existsSync(".git") && fs.existsSync(".githooks")) execFileSync("git", ["config", "core.hooksPath", ".githooks"], { stdio: "ignore" });
} catch { /* önemli değil */ }
