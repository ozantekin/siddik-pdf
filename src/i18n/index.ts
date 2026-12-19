import tr from "./tr.json";
type Dict = { [k: string]: string | Dict };
export function t(path: string, vars: Record<string, string> = {}): string {
  let cur: string | Dict = tr as Dict;
  for (const k of path.split(".")) {
    if (typeof cur === "string") break;
    cur = cur[k];
  }
  let s = typeof cur === "string" ? cur : path;
  for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
  return s;
}
