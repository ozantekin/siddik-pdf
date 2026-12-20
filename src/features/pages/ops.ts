import { engine } from "../../engine-instance";
import { t } from "../../i18n";
import { getFs } from "../../platform/fs";
import { useStore } from "../../store";
import { refreshHistory } from "../edit-text/actions";

const set = useStore.getState().set;

async function done(res: { sizes: { width: number; height: number }[] }): Promise<void> {
  const cur = Math.min(useStore.getState().currentPage, res.sizes.length - 1);
  set({ sizes: res.sizes, currentPage: cur, version: useStore.getState().version + 1, selection: null, editing: null });
  await refreshHistory();
}

function fail(e: unknown) {
  console.error(e);
  const code = (e as { code?: string })?.code;
  const m = e instanceof Error ? e.message : "";
  set({ notice: { kind: "error", text: code === "INVALID" || code === "PASSWORD" ? m : t("errGeneric") } });
}

async function run(f: () => Promise<{ sizes: { width: number; height: number }[] }>) {
  try {
    await done(await f());
  } catch (e) {
    fail(e);
  }
}

export const rotatePages = (i: number[], deg: 90 | -90 | 180) => run(async () => engine.rotatePages(i, deg));
export const deletePages = (i: number[]) => run(async () => engine.deletePages(i));
export const reorderPages = (order: number[]) => run(async () => engine.reorderPages(order));
export const duplicatePages = (i: number[]) => run(async () => engine.duplicatePages(i));
export const insertBlank = (at: number) => run(async () => engine.insertBlankPage(at));

/** Başka bir PDF'ten sayfa ekle (merge=true ise sona, tüm sayfalar). */
export async function insertFromPdf(at: number): Promise<void> {
  const f = await (await getFs()).openDialog();
  if (!f) return;
  await run(async () => engine.insertPagesFrom(f.data, at));
}

/** "1-3,5" biçimindeki aralığı 0 tabanlı sayfa dizisine çevirir. */
export function parseRange(text: string, max: number): number[] | null {
  const out: number[] = [];
  for (const part of text.split(",").map((x) => x.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!m) return null;
    const a = +m[1];
    const b = m[2] ? +m[2] : a;
    if (a < 1 || b < a || b > max) return null;
    for (let i = a; i <= b; i++) if (!out.includes(i - 1)) out.push(i - 1);
  }
  return out.length ? out : null;
}

export async function extractToFile(indices: number[]): Promise<void> {
  try {
    const data = await engine.extractPages(indices);
    const base = (useStore.getState().fileName ?? "belge.pdf").replace(/\.pdf$/i, "");
    await (await getFs()).saveAsDialog(`${base}-ayiklanan.pdf`, data);
  } catch (e) {
    fail(e);
  }
}
