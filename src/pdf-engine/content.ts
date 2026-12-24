/**
 * Sayfa içerik akışını okur (yalnızca durum takibi için) ve iki iş yapar:
 *  1. Akışın, sonuna güvenle ekleme yapılabilecek durumda olup olmadığını söyler (kapanmamış q, en üst düzeyde cm…).
 *  2. Filigran niteliğindeki metinleri (çapraz ya da soluk ve büyük) akıştan ayırır; metin silme (redaction)
 *     filigranın harflerini de götürmesin diye silmeden önce çıkarılır, sonra aynen geri konur.
 */
export type Mat = [number, number, number, number, number, number];
export const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];

/** Satır vektörü düzeni (PDF): önce `a`, sonra `b` uygulanır. */
export function mul(a: Mat, b: Mat): Mat {
  return [
    a[0] * b[0] + a[1] * b[2],
    a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2],
    a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4],
    a[4] * b[1] + a[5] * b[3] + b[5],
  ];
}

/** Metin yönü yatay/dikey eksenden 3°'den fazla sapıyor mu? */
export function isSkewed(dx: number, dy: number): boolean {
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const off = ((deg % 90) + 90) % 90;
  return Math.min(off, 90 - off) > 3;
}

export interface Token { v: string; start: number; end: number }

const WS = new Set([" ", "\n", "\r", "\t", "\f", "\0"]);
const DELIM = new Set(["(", ")", "<", ">", "[", "]", "{", "}", "/", "%"]);

/** İçerik akışı sözcükleyici. Dizeler, sözlükler, diziler ve satır içi görseller tek parça döner. */
export function tokenize(s: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const n = s.length;
  const skipString = (p: number): number => {
    let depth = 0;
    for (; p < n; p++) {
      if (s[p] === "\\") { p++; continue; }
      if (s[p] === "(") depth++;
      else if (s[p] === ")" && --depth === 0) return p + 1;
    }
    return n;
  };
  const skipGroup = (p: number): number => {
    let depth = 0;
    while (p < n) {
      const c = s[p];
      if (c === "(") { p = skipString(p); continue; }
      if (c === "[" || (c === "<" && s[p + 1] === "<")) { depth++; p += c === "<" ? 2 : 1; continue; }
      if (c === "]" || (c === ">" && s[p + 1] === ">")) { depth--; p += c === ">" ? 2 : 1; if (depth === 0) return p; continue; }
      if (c === "<") { const e = s.indexOf(">", p); p = e < 0 ? n : e + 1; continue; }
      p++;
    }
    return n;
  };
  while (i < n) {
    const c = s[i];
    if (WS.has(c)) { i++; continue; }
    if (c === "%") { while (i < n && s[i] !== "\n" && s[i] !== "\r") i++; continue; }
    const start = i;
    if (c === "(") i = skipString(i);
    else if (c === "[" || (c === "<" && s[i + 1] === "<")) i = skipGroup(i);
    else if (c === "<") { const e = s.indexOf(">", i); i = e < 0 ? n : e + 1; }
    else if (c === "/") { i++; while (i < n && !WS.has(s[i]) && !DELIM.has(s[i])) i++; }
    else {
      i++;
      while (i < n && !WS.has(s[i]) && !DELIM.has(s[i])) i++;
      if (s.slice(start, i) === "BI") {
        // satır içi görsel: ikili veri EI'ye kadar atlanır
        const id = s.indexOf("ID", i);
        const re = /[\s]EI(?=[\s]|$)/g;
        re.lastIndex = id < 0 ? i : id + 3;
        const m = re.exec(s);
        i = m ? m.index + 3 : n;
      }
    }
    out.push({ v: s.slice(start, i), start, end: i });
  }
  return out;
}

export type ResKind = "Font" | "ExtGState" | "XObject" | "Properties" | "ColorSpace";

interface State {
  ctm: Mat;
  gs: string[];
  fill: { cs?: string[]; sc?: string[] };
  stroke: { cs?: string[]; sc?: string[] };
  text: Map<string, string[]>;
}
const clone = (g: State): State => ({ ctm: [...g.ctm] as Mat, gs: [...g.gs], fill: { ...g.fill }, stroke: { ...g.stroke }, text: new Map(g.text) });
const initial = (): State => ({ ctm: [...IDENTITY] as Mat, gs: [], fill: {}, stroke: {}, text: new Map() });

export interface Lifted {
  /** true: sayfanın diğer metinlerinden önce çizilmişti (arkada), geri eklenirken de öne değil arkaya konur. */
  behind: boolean;
  /** `q … Q` ile sarılı, kendi başına çalışan akış parçası; kaynak adları `tokens` üzerinden yeniden adlandırılabilir. */
  tokens: string[];
  /** tokens içindeki kaynak adı kullanan sıralar */
  refs: { at: number; kind: ResKind; name: string }[];
}

export interface ScanHooks {
  /** ExtGState'in dolgu saydamlığı (ca); yoksa 1. */
  alpha(name: string): number;
  /** Bu XObject, içindeki metnin tamamı filigran niteliğinde olan bir form mu? */
  isWatermarkForm?(name: string, ctm: Mat): boolean;
}

export interface Scan {
  /** Filigranlar çıkarılmış akış */
  rest: string;
  lifted: Lifted[];
  /** Akışın sonuna ekleme yapılmadan önce q…Q ile yalıtılması gerekiyor mu? */
  leaks: boolean;
  /** Akış sonunda kapanmamış q sayısı */
  depth: number;
  /** Fazladan Q var mı (yalıtımda telafi için) */
  underflow: number;
  /** Filigran niteliğinde ve normal metin gösterme işlemi sayıları */
  water: number;
  plain: number;
}

const COLOR_FILL = new Set(["g", "rg", "k"]);
const COLOR_STROKE = new Set(["G", "RG", "K"]);
const TEXT_STATE = new Set(["Tc", "Tw", "Tz", "TL", "Tf", "Ts", "Tr"]);
const SHOW = new Set(["Tj", "TJ", "'", '"']);
const NUM = /^[+-]?(\d+\.?\d*|\.\d+)$/;

export function scan(src: string, hooks: ScanHooks, start: Mat = IDENTITY): Scan {
  const tk = tokenize(src);
  let g = initial();
  g.ctm = [...start] as Mat;
  let water = 0;
  let plain = 0;
  const stack: State[] = [];
  const marked: string[][] = [];
  let leaks = false;
  let underflow = 0;
  let args: Token[] = [];
  const cuts: { from: number; to: number; keep: string }[] = [];
  const lifted: Lifted[] = [];
  let seenPlainText = false;

  // açık BT bloğu
  let bt: { from: number; state: State; marked: string[][]; tm: Mat; lm: Mat; water: number; plain: number; ops: { op: string; args: string[] }[] } | null = null;

  const nums = () => args.map((a) => Number(a.v));
  const isWater = (tm: Mat): boolean => {
    const trm = mul(tm, g.ctm);
    if (isSkewed(trm[0], trm[1])) return true;
    const size = Number(g.text.get("Tf")?.[1] ?? 0) * Math.hypot(trm[0], trm[1]);
    const alpha = g.gs.reduce((a, name) => { const v = hooks.alpha(name); return v < 1 ? v : a; }, 1);
    return size >= 36 && alpha < 0.6;
  };

  /** Verilen işlemleri, o anki grafik durumunu kuran öneklerle birlikte bağımsız bir parçaya çevirir. */
  const build = (state: State, mk: string[][], body: { op: string; args: string[] }[], behind: boolean): Lifted => {
    const tokens: string[] = [];
    const refs: Lifted["refs"] = [];
    const emit = (op: string, a: string[]) => {
      const at = tokens.length;
      tokens.push(...a, op);
      if (op === "gs") refs.push({ at, kind: "ExtGState", name: a[0] });
      else if (op === "Tf") refs.push({ at, kind: "Font", name: a[0] });
      else if (op === "Do") refs.push({ at, kind: "XObject", name: a[0] });
      else if (op === "BDC" && a[1]?.startsWith("/")) refs.push({ at: at + 1, kind: "Properties", name: a[1] });
      else if ((op === "cs" || op === "CS") && !/^\/(Device(Gray|RGB|CMYK)|Pattern)$/.test(a[0])) refs.push({ at, kind: "ColorSpace", name: a[0] });
    };
    emit("q", []);
    for (const m of mk) emit(m[m.length - 1], m.slice(0, -1));
    if (state.ctm.some((v, i) => v !== IDENTITY[i])) emit("cm", state.ctm.map((v) => String(+v.toFixed(6))));
    for (const name of state.gs) emit("gs", [name]);
    for (const c of [state.fill.cs, state.fill.sc, state.stroke.cs, state.stroke.sc]) if (c) emit(c[c.length - 1], c.slice(0, -1));
    for (const [op, a] of state.text) emit(op, a);
    for (const o of body) emit(o.op, o.args);
    for (let i = 0; i < mk.length; i++) emit("EMC", []);
    emit("Q", []);
    return { behind, tokens, refs };
  };

  for (let i = 0; i < tk.length; i++) {
    const t = tk[i];
    const v = t.v;
    const isOperand = v[0] === "/" || v[0] === "(" || v[0] === "[" || v[0] === "<" || NUM.test(v) || v === "true" || v === "false" || v === "null";
    if (isOperand) { args.push(t); continue; }
    const a = args.map((x) => x.v);
    const top = stack.length === 0 && !bt;
    if (bt) bt.ops.push({ op: v, args: a });
    switch (v) {
      case "q": stack.push(clone(g)); break;
      case "Q": { const p = stack.pop(); if (p) g = p; else underflow++; break; }
      case "cm": if (args.length === 6) g.ctm = mul(nums() as Mat, g.ctm); if (top) leaks = true; break;
      case "gs": g.gs.push(a[0]); if (top) leaks = true; break;
      case "cs": g.fill = { cs: [...a, v] }; if (top) leaks = true; break;
      case "CS": g.stroke = { cs: [...a, v] }; if (top) leaks = true; break;
      case "sc": case "scn": g.fill = { ...g.fill, sc: [...a, v] }; if (top) leaks = true; break;
      case "SC": case "SCN": g.stroke = { ...g.stroke, sc: [...a, v] }; if (top) leaks = true; break;
      case "W": case "W*": if (top) leaks = true; break;
      case "BDC": case "BMC": marked.push([...a, v]); break;
      case "EMC": marked.pop(); break;
      case "BT": bt = { from: t.start, state: clone(g), marked: [...marked], tm: [...IDENTITY] as Mat, lm: [...IDENTITY] as Mat, water: 0, plain: 0, ops: [{ op: "BT", args: [] }] }; break;
      case "ET":
        if (bt) {
          water += bt.water;
          plain += bt.plain;
          if (bt.water && !bt.plain) {
            // BT içindeki renk/durum değişiklikleri ET'den sonra da geçerlidir: akışta kalmalı
            const keep = bt.ops.filter((o) => COLOR_FILL.has(o.op) || COLOR_STROKE.has(o.op) || TEXT_STATE.has(o.op) || /^(gs|cs|CS|sc|SC|scn|SCN)$/.test(o.op)).map((o) => [...o.args, o.op].join(" ")).join("\n");
            cuts.push({ from: bt.from, to: t.end, keep });
            lifted.push(build(bt.state, bt.marked, bt.ops, !seenPlainText));
          } else if (bt.plain) seenPlainText = true;
          bt = null;
        }
        break;
      case "Tm": if (bt && args.length === 6) bt.tm = bt.lm = nums() as Mat; break;
      case "Td": case "TD":
        if (bt && args.length === 2) {
          const [tx, ty] = nums();
          if (v === "TD") g.text.set("TL", [String(-ty)]);
          bt.tm = bt.lm = mul([1, 0, 0, 1, tx, ty], bt.lm);
        }
        break;
      case "T*": if (bt) bt.tm = bt.lm = mul([1, 0, 0, 1, 0, -Number(g.text.get("TL")?.[0] ?? 0)], bt.lm); break;
      case "Do": {
        const name = a[0];
        if (name && hooks.isWatermarkForm?.(name, g.ctm)) {
          cuts.push({ from: args[0].start, to: t.end, keep: "" });
          lifted.push(build(clone(g), [...marked], [{ op: "Do", args: a }], !seenPlainText));
        }
        break;
      }
      default:
        if (COLOR_FILL.has(v)) { g.fill = { sc: [...a, v] }; if (top) leaks = true; }
        else if (COLOR_STROKE.has(v)) { g.stroke = { sc: [...a, v] }; if (top) leaks = true; }
        else if (TEXT_STATE.has(v)) { g.text.set(v, a); if (top) leaks = true; }
        else if (bt && SHOW.has(v)) {
          if (v === '"') { g.text.set("Tw", [a[0]]); g.text.set("Tc", [a[1]]); }
          if (v !== "Tj" && v !== "TJ") bt.tm = bt.lm = mul([1, 0, 0, 1, 0, -Number(g.text.get("TL")?.[0] ?? 0)], bt.lm);
          if (isWater(bt.tm)) bt.water++;
          else bt.plain++;
        }
    }
    args = [];
  }

  let rest = "";
  let at = 0;
  for (const c of cuts) {
    rest += src.slice(at, c.from) + "\n" + c.keep + "\n";
    at = c.to;
  }
  rest += src.slice(at);
  return { rest, lifted, leaks: leaks || stack.length > 0 || underflow > 0, depth: stack.length, underflow, water, plain };
}
