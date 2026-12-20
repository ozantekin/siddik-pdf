// Özel yazı türleri için sentetik PDF'ler üretir: Type3, dikey yazı (Identity-V), sağdan sola (Arapça/İbranice, ToUnicode'lu).
// Kullanım: node tests/fixtures/_gen/make_special.mjs
import fs from "node:fs";
import { fileURLToPath } from "node:url";
const dir = fileURLToPath(new URL("..", import.meta.url));

function build(objs, trailerExtra = "") {
  let out = "%PDF-1.7\n"; const offs = [];
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const x = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R ${trailerExtra}>>\nstartxref\n${x}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
const stream = (s, extra = "") => `<< /Length ${s.length} ${extra}>>\nstream\n${s}\nendstream`;

// Type3: "A" harfi bir kare olarak çizilir.
const t3content = "BT /F1 24 Tf 72 700 Td (AAA AA) Tj ET";
const glyph = "1000 0 0 0 750 750 d1\n0 0 750 750 re f";
fs.writeFileSync(dir + "type3.pdf", build([
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
  stream(t3content),
  "<< /Type /Font /Subtype /Type3 /FontBBox [0 0 750 750] /FontMatrix [0.001 0 0 0.001 0 0] /CharProcs << /sq 6 0 R >> /Encoding << /Type /Encoding /Differences [65 /sq] >> /FirstChar 65 /LastChar 65 /Widths [1000] >>",
  stream(glyph),
]));

// Sağdan sola: Helvetica ile gösterilen ama Unicode'u İbranice olan metin için ToUnicode'lu basit font.
const tu = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def 1 begincodespacerange <00> <FF> endcodespacerange 3 beginbfchar <41> <05D0> <42> <05D1> <43> <05D2> endbfchar endcmap end end";
fs.writeFileSync(dir + "rtl.pdf", build([
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
  stream("BT /F1 24 Tf 72 700 Td (ABC ABC) Tj ET"),
  "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /ToUnicode 6 0 R >>",
  stream(tu),
]));
// Dikey yazı: Identity-V kodlamalı Type0 font (gömülü değil; ToUnicode ile Latin harfler).
const tv = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def 1 begincodespacerange <0000> <FFFF> endcodespacerange 3 beginbfchar <0041> <0041> <0042> <0042> <0043> <0043> endbfchar endcmap end end";
fs.writeFileSync(dir + "vertical.pdf", build([
  "<< /Type /Catalog /Pages 2 0 R >>",
  "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
  stream("BT /F1 24 Tf 300 700 Td <004100420043> Tj ET"),
  "<< /Type /Font /Subtype /Type0 /BaseFont /Dikey /Encoding /Identity-V /DescendantFonts [6 0 R] /ToUnicode 8 0 R >>",
  "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Dikey /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 7 0 R /DW 1000 >>",
  "<< /Type /FontDescriptor /FontName /Dikey /Flags 4 /FontBBox [0 0 1000 1000] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>",
  stream(tv),
]));
console.log("type3.pdf, rtl.pdf, vertical.pdf yazıldı");
