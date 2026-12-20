/** Aynı komut hem klavyeden hem yerel menüden gelirse (macOS) iki kez çalışmasın. */
const last = new Map<string, { at: number; src: string }>();
export function isDuplicate(id: string, src: "key" | "menu", now = performance.now()): boolean {
  const prev = last.get(id);
  last.set(id, { at: now, src });
  return !!prev && prev.src !== src && now - prev.at < 250;
}

