// What the strip shows before and after. The old line always comes from the diff; it is never "the new line minus a part".
//   insert   the line existed; something was put into it        A [new] Z
//   replace  a part was swapped for another                     A [old -> new] Z
//   close    only a gap, or some text inside the part, went     A f1 [old -> ] f2 Z   (f1, f2 take the colour at the end)
//   line     the whole line is new, or too much of it changed   A [f1] Z  comes in complete; f1 takes the colour
//   cut      a part was taken out of a line that is still there A [old] Z
//   drop     the whole line was taken out                       it is struck through
const word = (c) => c !== undefined && /[\p{L}\p{N}_]/u.test(c), solid = (s) => (s.match(/[\p{L}\p{N}_]/gu) ?? []).length;
const same = (a, b) => { let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++; let q = 0; while (q < a.length - p && q < b.length - p && a.at(-1 - q) === b.at(-1 - q)) q++; return [p, q]; };
const places = (line, part) => { const at = []; for (let i = line.indexOf(part); i >= 0; i = line.indexOf(part, i + 1)) at.push(i); return at; };

/** The lines that may be this one as it was: the same block of the diff, nearest place first. */
function partners(hit, mine, others) {
  const near = others.filter((l) => l.file === hit.file && l.block === hit.block), own = mine.filter((l) => l.block === hit.block && l.file === hit.file), k = own.indexOf(hit), even = near.length === own.length;
  return near.map((l, i) => ({ text: l.text.trim(), sure: even && i === k, d: Math.abs(i - k) })).filter((l) => l.text).sort((a, b) => a.d - b.d);
}
/** code: { line, new | gone }, lines: { added, removed } from the diff -> { kind, a, f1, old, neu, f2, z, was, file } or { error } */
export function codeStory(code, lines) {
  const { line } = code, cutting = !code.new, part = code.new ?? code.gone, mine = cutting ? lines.removed : lines.added, others = cutting ? lines.added : lines.removed, hits = mine.filter((l) => l.text.trim() === line);
  if (!hits.length) return { error: `code.line isn't ${cutting ? "a removed" : "an added"} line of this change, word for word: ${line.slice(0, 80)}` };
  if (others.filter((l) => l.text.trim() === line).length >= hits.length) return { error: `code.line only moved; it reads the same before and after. Pick a line that changed: ${line.slice(0, 80)}` };
  const at = places(line, part), found = new Map(); let close = null;
  for (const hit of hits) for (const o of partners(hit, mine, others)) {
    for (const i of at) {
      const A = line.slice(0, i), Z = line.slice(i + part.length); if (!o.text.startsWith(A) || !o.text.endsWith(Z) || o.text.length < A.length + Z.length) continue;
      const mid = o.text.slice(A.length, o.text.length - Z.length); if (!(o.sure || solid(A + Z) >= 4 || mid === "")) continue; const key = o.text + "|" + mid + "|" + A; if (!found.has(key)) found.set(key, { hit, A, Z, mid, was: o.text, d: o.d });
    }
    const [p, q] = same(line, o.text), k = (p + q) / Math.max(line.length, o.text.length); if (!close || k > close.k) close = { k, p, q, was: o.text, hit, sure: o.sure };
  }
  const all = [...found.values()].sort((a, b) => (a.mid.length - b.mid.length) || a.d - b.d), first = all[0];
  if (first && new Set(all.filter((x) => x.was === first.was && x.mid === first.mid).map((x) => x.A)).size > 1 && !(first.A + first.Z === first.was && new Set(all.filter((x) => x.mid === "").map((x) => x.A + x.Z)).size === 1)) return { error: `code: "${part}" is in the line more than once. Give a longer part, so it's clear which one changed` };
  if (first) {
    const { A, Z, mid, hit, was } = first, base = { file: hit.file, was: cutting ? line : was, now: cutting ? was : line };
    if (cutting) return mid === "" ? { ...base, kind: "cut", a: A, f1: "", old: part, neu: "", f2: "", z: Z } : { error: `code: "${part}" wasn't taken out, it was replaced: the line now reads "${was}". Give that line, and as "new" the part that differs` };
    if (mid === "") return { ...base, kind: "insert", a: A, f1: "", old: "", neu: part, f2: "", z: Z };
    // swap only what differs, but whole words and numbers
    let [p, q] = same(mid, part); const letters = mid.slice(p, mid.length - q).trim() && part.slice(p, part.length - q).trim();
    if (letters) { while (p > 0 && word(part[p - 1]) && (word(part[p]) || word(mid[p]))) p--; while (q > 0 && word(part[part.length - q]) && (word(part[part.length - q - 1]) || word(mid[mid.length - q - 1]))) q--; }
    const old = mid.slice(p, mid.length - q), neu = part.slice(p, part.length - q), f1 = part.slice(0, p), f2 = q ? part.slice(-q) : "";
    if (old.length > 32) return whole(hit, true);
    if (!neu.trim()) {
      // the words on both sides light up whole, however little of them was given
      const l = A + f1, r = f2 + Z, in_ = (s, k) => word(s[k]) || s[k] === "\\" || (/['"]/.test(s[k] ?? "") && s[k - 1] === "\\"); let i = l.length, j = 0; while (i > 0 && in_(l, i - 1)) i--; while (j < r.length && in_(r, j)) j++; i = Math.min(i, A.length); j = Math.max(j, f2.length);
      return { ...base, kind: "close", a: l.slice(0, i), f1: l.slice(i), old, neu, f2: r.slice(0, j), z: r.slice(j) };
    }
    return { ...base, kind: old ? "replace" : "insert", a: A + f1, f1: "", old, neu, f2: "", z: f2 + Z };
  }
  // the line has an older self, but the part doesn't cover all that changed: showing it would put a line on screen that never was
  if (close && (close.k >= 0.45 || (close.sure && close.k >= 0.25)) && close.p + close.q >= 6 && part !== line) {
    let { p, q } = close; while (p > 0 && word(line[p - 1]) && word(line[p])) p--; while (q > 0 && word(line[line.length - q]) && word(line[line.length - q - 1])) q--; const full = line.slice(p, line.length - q);
    if (cutting) return { error: `code: without "${part}" the line isn't what it reads now: "${close.was}". Give the line as it is after the change, and as "new" the part that differs` };
    if (full.trim() && full.length <= 32 && close.was.length - p - q <= 32) return { error: `code: before the change the line read "${close.was}". Give "new" as "${full}", so the film shows the whole difference` };
    return whole(close.hit, true);
  }
  return whole(hits[0], !!close?.sure && close.k >= 0.15);
  function whole(hit, rewritten) {
    if (cutting) return { kind: "drop", file: hit.file, was: line, now: null, a: line, f1: "", old: "", neu: "", f2: "", z: "" };
    const i = Math.max(0, at[0] ?? 0); return { kind: "line", rewritten, file: hit.file, was: rewritten ? close?.was ?? null : null, now: line, a: line.slice(0, i), f1: part, old: "", neu: "", f2: "", z: line.slice(i + part.length) };
  }
}
