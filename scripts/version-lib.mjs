// Sürüm yardımcıları (bağımlılıksız). release.mjs ve testler kullanır.
export const parse = (v) => {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z]+)\.(\d+))?$/.exec(v);
  if (!m) throw new Error(`Geçersiz sürüm: ${v}`);
  return { major: +m[1], minor: +m[2], patch: +m[3], pre: m[4] ?? null, n: m[5] === undefined ? null : +m[5] };
};
export const isPrerelease = (v) => parse(v).pre !== null;

/** kind: patch | minor | major | beta. Ön sürümde patch/minor/major, ön sürümü bitirip kararlı sürüme geçer (1.0.0-beta.1 → 1.0.0). */
export function bump(version, kind) {
  const p = parse(version);
  const core = (a, b, c) => `${a}.${b}.${c}`;
  if (kind === "beta") {
    if (p.pre) return `${core(p.major, p.minor, p.patch)}-${p.pre}.${p.n + 1}`;
    return `${core(p.major, p.minor, p.patch + 1)}-beta.0`;
  }
  if (p.pre) {
    // ön sürümden çıkış: patch → aynı çekirdek; minor/major yalnızca çekirdek o seviyede değilse ilerler
    if (kind === "patch") return core(p.major, p.minor, p.patch);
    if (kind === "minor") return p.patch === 0 ? core(p.major, p.minor, 0) : core(p.major, p.minor + 1, 0);
    if (kind === "major") return p.minor === 0 && p.patch === 0 ? core(p.major, 0, 0) : core(p.major + 1, 0, 0);
  }
  if (kind === "patch") return core(p.major, p.minor, p.patch + 1);
  if (kind === "minor") return core(p.major, p.minor + 1, 0);
  if (kind === "major") return core(p.major + 1, 0, 0);
  throw new Error(`Bilinmeyen tür: ${kind}`);
}

export const UNRELEASED = "## [Yayınlanmamış]";

/** Changelog metninden "Yayınlanmamış" bölümünün gövdesi (başlıksız). */
export function unreleasedBody(md) {
  const i = md.indexOf(UNRELEASED);
  if (i < 0) return "";
  const rest = md.slice(i + UNRELEASED.length);
  const j = rest.search(/^## \[/m);
  return (j < 0 ? rest : rest.slice(0, j)).trim();
}

/** Boşluk/yer tutucu dışında içerik var mı? (### başlıkları tek başına içerik sayılmaz) */
export const hasEntries = (body) => body.split("\n").some((l) => /^\s*[-*]\s+\S/.test(l));

/** Kararlı sürümde Yayınlanmamış bölümünü sürüm başlığına çevirir ve üste boş bir Yayınlanmamış ekler. */
export function releaseChangelog(md, version, date) {
  const body = unreleasedBody(md);
  const i = md.indexOf(UNRELEASED);
  const afterHead = md.slice(i + UNRELEASED.length);
  const j = afterHead.search(/^## \[/m);
  const tail = j < 0 ? "" : afterHead.slice(j);
  return `${md.slice(0, i)}${UNRELEASED}\n\n## [${version}] - ${date}\n\n${body}\n\n${tail}`.replace(/\n{3,}/g, "\n\n").replace(/\s*$/, "\n");
}

/** Release açıklaması: sürüme ait bölüm, yoksa Yayınlanmamış. */
export function notesFor(md, version) {
  const head = `## [${version}]`;
  const i = md.indexOf(head);
  if (i >= 0) {
    const rest = md.slice(i + head.length);
    const nl = rest.indexOf("\n");
    const after = rest.slice(nl + 1);
    const j = after.search(/^## \[/m);
    return (j < 0 ? after : after.slice(0, j)).trim();
  }
  return unreleasedBody(md);
}
