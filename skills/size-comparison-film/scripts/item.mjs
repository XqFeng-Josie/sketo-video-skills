// What the plan needs to know about a thing: its true size, its outline, and the lines of its label.
import { asWritten, metric, imperial, figures, metres } from "./units.mjs";

const BANDS = 48;
/** Outline and box of a model at height 1, turned by some degrees: how far it reaches left and right in each of 48 slices from the floor up. */
export function outline(made, turn = 0) {
  const a = (turn * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), lo = new Float64Array(BANDS).fill(9), hi = new Float64Array(BANDS).fill(-9); let y0 = 9, y1 = -9;
  const put = (x, z) => { const b = Math.max(0, Math.min(BANDS - 1, Math.floor(z * BANDS))); if (x < lo[b]) lo[b] = x; if (x > hi[b]) hi[b] = x; };
  for (const p of made.parts) {
    const v = p.verts, X = (i) => v[i * 3] * c - v[i * 3 + 1] * s; for (let i = 0; i < v.length; i += 3) { const y = v[i] * s + v[i + 1] * c; put(X(i / 3), v[i + 2]); if (y < y0) y0 = y; if (y > y1) y1 = y; }
    for (let f = 0; f < p.faces.length; f += p.sides) { let a0 = p.faces[f], b0 = p.faces[f + 1]; for (let k = 0; k < p.sides; k++) { a0 = p.faces[f + k]; b0 = p.faces[f + ((k + 1) % p.sides)]; const za = v[a0 * 3 + 2], zb = v[b0 * 3 + 2]; if (Math.abs(za - zb) * BANDS > 1.2) for (let q = 1, n = Math.ceil(Math.abs(za - zb) * BANDS * 1.5); q < n; q++) put(X(a0) + ((X(b0) - X(a0)) * q) / n, za + ((zb - za) * q) / n); } }
  }
  return { lo, hi, left: -Math.min(...lo), right: Math.max(...hi), front: -y0, back: y1 };
}
/** How far an outline reaches between two heights (0 to 1): [left, right], or null where there is nothing. */
export function reach(o, z0, z1) { let l = 9, r = -9; for (let b = Math.max(0, Math.floor(z0 * BANDS)); b <= Math.min(BANDS - 1, Math.floor(z1 * BANDS)); b++) { l = Math.min(l, o.lo[b]); r = Math.max(r, o.hi[b]); } return l < r ? [l, r] : null; }

/** The size in words: "about", "3.7–4 m", "12–13 ft". A number stays in the unit it was written in; only the other system is worked out. */
export function words(t, film) {
  const list = [t.height ?? t.length].flat(), v = list.map((x) => metres(x)), d = figures(list[0]), kept = list.map((x) => asWritten(x)), range = (p) => { if (p.length < 2 || p[0] === p[1]) return p[0]; const cut = (s) => s.match(/^([\d.,½]+) (\S+)$/), a = cut(p[0]), b = cut(p[1]); return a && b && a[2] === b[2] ? `${a[1]}–${b[1]} ${b[2]}` : p.join(" – "); };
  const one = (system, f) => range(kept.every((k) => k?.system === system) ? kept.map((k) => k.text) : v.map((x) => f(x, d))), m = t.metric ?? one("metric", metric), i = t.imperial ?? one("imperial", imperial), first = film.units === "imperial";
  // on a wall that measures heights, a length has to say that it is one: "1.8 m long"; in Chinese the word comes first
  const chinese = /[\u3400-\u9fff]/.test(t.name ?? ""), number = t.says ?? (first ? i : m), about = t.about ? film.words?.about ?? (chinese ? "约" : "about") : "", long = t.way === "length" && !/long|wide|长|宽/.test(number) ? film.words?.long ?? (chinese ? "长" : "long") : "", before = /[\u3400-\u9fff]/.test(long);
  return { number, also: film.second === false || (t.says && !t.metric && !t.imperial) ? "" : first ? m : i, about: before ? long + about : about, long: before ? "" : long };
}
