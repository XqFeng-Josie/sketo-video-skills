// Small maths shared by the story and the drawing. Runs in Node (checks) and in the page (pictures) alike.
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t, D = Math.PI / 180, TAU = Math.PI * 2;
export const E = {
  lin: (t) => t, io: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t), in: (t) => t ** 3, in2: (t) => t * t, out: (t) => 1 - (1 - t) ** 3, out2: (t) => 1 - (1 - t) ** 2,
  back: (t) => { const c = 1.9, u = t - 1; return 1 + (c + 1) * u ** 3 + c * u * u; }, hold: (t) => (t < 1 ? 0 : 1),
};
export const u01 = (t, a, b) => clamp((t - a) / (b - a)), tw = (t, a, b, e = "io") => E[e](u01(t, a, b));
const mixv = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => lerp(v, b[i], k)) : lerp(a, b, k)), val = (v, t) => (typeof v === "function" ? v(t) : v);
/** keys [[t, value, ease, bulge]], sorted by time. A value is a number, a list, or a function of time (something that moves);
 *  the ease shapes the move into that key and the bulge bends a point's path sideways. */
export function key(t, ks) {
  if (t <= ks[0][0]) return val(ks[0][1], t);
  let lo = 0, hi = ks.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ks[m][0] <= t) lo = m; else hi = m - 1; }
  if (lo === ks.length - 1) return val(ks[lo][1], t);
  const [t0, a0] = ks[lo], [t1, b0, e, bul] = ks[lo + 1], a = val(a0, t), b = val(b0, t), k = E[e || "io"](clamp((t - t0) / (t1 - t0))), v = mixv(a, b, k);
  if (bul && Array.isArray(a)) { const dx = b[0] - a[0], dy = b[1] - a[1], s = Math.sin(Math.PI * clamp(k)) * bul; return [v[0] - dy * s, v[1] + dx * s, ...v.slice(2)]; }
  return v;
}
/** a knock that rings out: starts at t0, `hz` swings a second, gone after about `len` seconds */
export const ring = (t, t0, hz = 4, len = 0.6) => (t < t0 ? 0 : Math.exp((-4 * (t - t0)) / len) * Math.sin(TAU * hz * (t - t0)));
export const bump = (t, t0, len) => (t < t0 || t > t0 + len ? 0 : Math.sin((Math.PI * (t - t0)) / len));
/** a thrown point: from a (at t0) to b (at t1), rising `h` above the straight line */
export const arc = (t, t0, t1, a, b, h) => { const u = u01(t, t0, t1); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - 4 * h * u * (1 - u)]; };
export const noise = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
/** seeded choices: the same seed always tells the same story */
export function chance(seed) { let s = (seed * 2654435761) >>> 0 || 1; const next = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; next(); return { next, pick: (l) => l[Math.floor(next() * l.length)], flip: (p = 0.5) => next() < p }; }
