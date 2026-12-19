import { useState } from "react";
import { openPdf, pageLines, replaceLine, save } from "./pdf-engine/spike";
import sansUrl from "./pdf-engine/fonts/LiberationSans-Regular.ttf?url";
import * as mupdf from "mupdf";

// Faz 0 spike arayüzü: PDF aç → ilk metin satırını Türkçe metinle değiştir → önce/sonra göster.
function render(data: Uint8Array): string {
  const pix = openPdf(data)
    .loadPage(0)
    .toPixmap(mupdf.Matrix.scale(1.2, 1.2), mupdf.ColorSpace.DeviceRGB, false, true);
  return URL.createObjectURL(new Blob([pix.asPNG() as BlobPart], { type: "image/png" }));
}

export default function App() {
  const [before, setBefore] = useState<string>();
  const [after, setAfter] = useState<string>();
  const [info, setInfo] = useState("Bir PDF seçin.");

  async function onFile(f: File) {
    try {
      const data = new Uint8Array(await f.arrayBuffer());
      setBefore(render(data));
      const doc = openPdf(data);
      const line = pageLines(doc, 0)[0];
      if (!line) return setInfo("Bu sayfa taranmış bir görüntü; metni doğrudan düzenlenemez.");
      const font = new Uint8Array(await (await fetch(sansUrl)).arrayBuffer());
      replaceLine(doc, { pageIndex: 0, line, newText: "Düzenlendi: çğıİöşü ÇĞIİÖŞÜ", fontData: font });
      setAfter(render(save(doc)));
      setInfo(`Değiştirilen satır: "${line.text}"`);
    } catch (e) {
      console.error(e);
      setInfo("Dosya işlenemedi. Başka bir PDF ile tekrar deneyin.");
    }
  }

  return (
    <main style={{ fontFamily: "system-ui", padding: 16 }}>
      <h1>Sıddık PDF — Faz 0 spike</h1>
      <input type="file" accept="application/pdf" onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
      <p data-testid="info">{info}</p>
      <div style={{ display: "flex", gap: 16 }}>
        {before && <img src={before} alt="önce" style={{ maxWidth: "48%" }} />}
        {after && <img src={after} alt="sonra" style={{ maxWidth: "48%" }} />}
      </div>
    </main>
  );
}
