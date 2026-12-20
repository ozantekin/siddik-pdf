/** EXIF yönünü (1–8) okur; JPEG değilse veya etiket yoksa 1. */
export function exifOrientation(d: Uint8Array): number {
  if (d.length < 12 || d[0] !== 0xff || d[1] !== 0xd8) return 1;
  let p = 2;
  while (p + 4 < d.length) {
    if (d[p] !== 0xff) return 1;
    const marker = d[p + 1];
    const len = (d[p + 2] << 8) | d[p + 3];
    if (marker === 0xe1 && d[p + 4] === 0x45 && d[p + 5] === 0x78 && d[p + 6] === 0x69 && d[p + 7] === 0x66) {
      const t = p + 10; // TIFF başlığı
      const le = d[t] === 0x49;
      const u16 = (o: number) => (le ? d[o] | (d[o + 1] << 8) : (d[o] << 8) | d[o + 1]);
      const u32 = (o: number) => (le ? (d[o] | (d[o + 1] << 8) | (d[o + 2] << 16) | (d[o + 3] << 24)) >>> 0 : ((d[o] << 24) | (d[o + 1] << 16) | (d[o + 2] << 8) | d[o + 3]) >>> 0);
      const ifd = t + u32(t + 4);
      if (ifd + 2 > d.length) return 1;
      const n = u16(ifd);
      for (let i = 0; i < n; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 12 > d.length) break;
        if (u16(e) === 0x0112) { const v = u16(e + 8); return v >= 1 && v <= 8 ? v : 1; }
      }
      return 1;
    }
    if (marker === 0xda) return 1; // görüntü verisi başladı
    p += 2 + len;
  }
  return 1;
}

/** Orientation → birim kareyi dönüştüren katsayılar: X = x0 + ax*u + cx*v, Y = y0 + ay*u + cy*v (u sağa, v aşağı). */
const T: Record<number, [number, number, number, number, number, number]> = {
  1: [0, 1, 0, 0, 0, 1],
  2: [1, -1, 0, 0, 0, 1],
  3: [1, -1, 0, 1, 0, -1],
  4: [0, 1, 0, 1, 0, -1],
  5: [0, 0, 1, 0, 1, 0],
  6: [1, 0, -1, 0, 1, 0],
  7: [1, 0, -1, 1, -1, 0],
  8: [0, 0, 1, 1, -1, 0],
};
/** [x0X, ax, cx, y0Y, ay, cy] */
export function orientationMatrix(o: number): [number, number, number, number, number, number] {
  const [x0, ax, cx, y0, ay, cy] = T[o] ?? T[1];
  return [x0, ax, cx, y0, ay, cy];
}

/** Tanınmayan biçimleri (WebP, HEIC, GIF…) için kullanıcıya yönelik ileti; PNG/JPEG ise null. */
export function unsupportedImageMessage(d: Uint8Array): string | null {
  const ascii = (a: number, b: number) => String.fromCharCode(...d.subarray(a, b));
  if (d.length > 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "WebP görseller desteklenmiyor. Görseli PNG veya JPG olarak kaydedip tekrar deneyin.";
  if (d.length > 12 && ascii(4, 8) === "ftyp" && /heic|heix|mif1|hevc|heim|heis/.test(ascii(8, 12))) return "HEIC (iPhone) görselleri desteklenmiyor. Fotoğrafı JPG olarak dışa aktarıp tekrar deneyin.";
  return null;
}
