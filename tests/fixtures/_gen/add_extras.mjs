// rich-base.pdf'e ek dosya ve "Not" açıklaması ekleyip rich.pdf üretir.
import fs from "node:fs";
import * as mupdf from "mupdf";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL("..", import.meta.url));
const doc = mupdf.Document.openDocument(fs.readFileSync(dir + "rich-base.pdf"), "application/pdf");
const spec = doc.addEmbeddedFile("ek.txt", "text/plain", new TextEncoder().encode("Ek dosya içeriği: ğüşiöç"), new Date("2026-01-01"), new Date("2026-01-01"));
doc.insertEmbeddedFile("ek.txt", spec);
const page = doc.loadPage(1);
const a = page.createAnnotation("Text");
a.setRect([400, 700, 420, 720]); a.setContents("Yapışkan not: kaybolmamalı"); a.update();
fs.writeFileSync(dir + "rich.pdf", doc.saveToBuffer("garbage=compact").asUint8Array());
fs.rmSync(dir + "rich-base.pdf");
console.log("rich.pdf yazıldı");
