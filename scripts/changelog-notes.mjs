// Kullanım: node scripts/changelog-notes.mjs 1.0.0  → release açıklaması (Markdown) stdout'a yazılır.
import fs from "node:fs";
import { notesFor } from "./version-lib.mjs";
const v = process.argv[2];
console.log(notesFor(fs.readFileSync("CHANGELOG.md", "utf8"), v) || "Bu sürümde iç iyileştirmeler yapıldı.");
