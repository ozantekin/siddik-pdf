import * as Comlink from "comlink";
import { PdfEngine } from "./engine";

const fontUrls = import.meta.glob("./fonts/*.ttf", { query: "?url", import: "default", eager: true }) as Record<string, string>;

async function loadFont(file: string): Promise<Uint8Array> {
  const url = fontUrls[`./fonts/${file}`];
  const res = await fetch(url);
  return new Uint8Array(await res.arrayBuffer());
}

Comlink.expose(new PdfEngine(loadFont));
// MuPDF WASM'ı en üst düzey `await` ile başlar; bu satıra gelinceye dek gelen mesajlar kaybolabilir.
// İstemci bu "hazır" iletisini bekledikten sonra çağrı yapar.
postMessage("siddik-engine-ready");
