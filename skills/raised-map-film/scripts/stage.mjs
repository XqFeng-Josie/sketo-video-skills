// The things on the table: the sheet, the land that rises from it, cords, pins, paper flags and slips.
import { Film, camera, keys, smooth } from "./blend/scene.mjs";
import { Grid, blur, clamp, distance, ease, lerp, resize } from "./grid.mjs";

/** Sizes in the scene's own units. win: the land; around it the sheet's margins, wide where the words stand. */
const F16 = [1920, 1080], F9 = [1080, 1920], F4 = [1080, 1350], F1 = [1080, 1080];
export const SHEETS = {
  "16:9": { size: F16, below: { win: [9.7, 6.1], left: 0.45, right: 0.45, top: 0.42, foot: 2.04 }, top: { win: [9.7, 5.9], left: 0.45, right: 0.45, top: 1.98, foot: 0.58 }, side: { win: [8.1, 6.9], left: 3.1, right: 0.42, top: 0.42, foot: 0.58 }, "side-right": { win: [8.1, 6.9], left: 0.42, right: 3.1, top: 0.42, foot: 0.58 }, inside: { win: [10.3, 7], left: 0.36, right: 0.36, top: 0.36, foot: 0.56 } },
  "9:16": { size: F9, below: { win: [6.2, 10.5], left: 0.4, right: 0.4, top: 0.42, foot: 3.6 }, top: { win: [6.2, 10.5], left: 0.4, right: 0.4, top: 3.35, foot: 0.6 }, inside: { win: [6.4, 12.4], left: 0.32, right: 0.32, top: 0.34, foot: 0.58 } },
  "4:5": { size: F4, below: { win: [7, 8.8], left: 0.42, right: 0.42, top: 0.42, foot: 2.9 }, top: { win: [7, 8.6], left: 0.42, right: 0.42, top: 3.05, foot: 0.58 }, inside: { win: [7.3, 10.3], left: 0.34, right: 0.34, top: 0.36, foot: 0.56 } },
  "1:1": { size: F1, below: { win: [7.7, 7.3], left: 0.42, right: 0.42, top: 0.42, foot: 2.75 }, top: { win: [7.7, 7.1], left: 0.42, right: 0.42, top: 2.85, foot: 0.58 }, inside: { win: [8.2, 8.7], left: 0.34, right: 0.34, top: 0.36, foot: 0.56 } },
};
/** strip: a band between the land and the credit, for the profile of a race or a row of stamps. caption: the opening line stands below the land instead of between the land and a title above it, where ridges would hide it. */
export function sheetFor(format, { layout = "below", strip = 0, caption = false } = {}) {
  const f = SHEETS[format], g = f[layout] ?? f.below, [mw, h0] = g.win, mh = h0 - strip * 0.55, foot = g.foot + strip + (caption ? 0.76 : 0), left = -mw / 2 - g.left, right = mw / 2 + g.right, low = -mh / 2 - foot, high = mh / 2 + g.top - (caption ? 0.2 : 0);
  return { size: f.size, format, layout: f[layout] ? layout : "below", win: [mw, mh], strip, foot, caption, w: right - left, h: high - low, at: [(left + right) / 2, (high + low) / 2], left, right, low, high, tall: f.size[1] >= f.size[0] };
}

/** A map that was folded: panels tilt a little, one up, one down. */
export function folds(sheet, amount = 0.045) {
  const nx = sheet.tall ? 2 : 4, ny = sheet.tall ? 4 : 2, tri = (t) => { const x = ((t % 2) + 2) % 2, d = Math.abs(x - 1); return 1 - Math.sqrt(d * d + 0.0025); };
  return (x, y) => { const u = ((x - sheet.left) / sheet.w) * nx, v = ((y - sheet.low) / sheet.h) * ny; return amount * (0.62 * tri(u + 1) + 0.38 * tri(v)); };
}

/** Heights in metres to heights on the table. A whole region is worn down a little: at that size real ridges would stand like bristles. Gives a grid of w points across and the way to read it. */
export function relief(L, sheet, { tall = 2.3, w = 1200, edge = 0.11, base = null, plinth = 0 } = {}) {
  const [mw, mh] = sheet.win, h = Math.round((w * mh) / mw), wide = clamp((L.km[0] - 50) / 170) * 0.034, g = wide ? blur(resize(L.h, w, h), (wide * w) / mw) : resize(L.h, w, h), lo = base ?? L.lo, natural = ((L.hi - lo) / 1000) * (mw / L.km[0]), k = tall / ((wide ? g.range()[1] : L.hi) - lo), ez = edge * Math.min(mw, mh), px = mw / (w - 1);
  const fold = folds(sheet), z = Grid.from(w, h, (i, j) => { const x = Math.min(i, w - 1 - i) * px, y = Math.min(j, h - 1 - j) * px, m = edge ? ease(x / ez) * ease(y / ez) : 1, v = Math.max(0, (g.d[j * w + i] - lo) * k) * m; return edge ? v + fold(i * px - mw / 2, mh / 2 - j * px) * Math.max(0, 1 - v * 5) : v + plinth; }); // where the land is low it keeps the sheet's own folds
  const u = (x) => x / mw + 0.5, v = (y) => 0.5 - y / mh, at = (x, y) => (Math.abs(x) > mw / 2 || Math.abs(y) > mh / 2 ? 0 : z.uv(u(x), v(y)));
  const normal = (x, y, e = px * 1.5) => { const a = (at(x - e, y) - at(x + e, y)) / (2 * e), b = (at(x, y - e) - at(x, y + e)) / (2 * e), l = Math.hypot(a, b, 1); return [a / l, b / l, 1 / l]; };
  return { z, at, normal, natural, times: tall / natural, px };
}

const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((v) => v / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Points at even steps along a line. */
export function even(pts, d) { const out = [pts[0]]; let left = d; for (let i = 1; i < pts.length; i++) { let a = pts[i - 1]; const b = pts[i]; let l = len(sub(b, a)); while (l >= left) { a = a.map((v, k) => v + ((b[k] - v) * left) / l); out.push(a); l -= left; left = d; } left -= l; } if (len(sub(out.at(-1), pts.at(-1))) > d * 0.3) out.push(pts.at(-1)); return out; }
/** Takes the shake out of a recorded or hand-made line. Its ends stay. */
export function soften(pts, n) { if (pts.length < 3) return pts; let a = pts; for (let k = 0; k < n; k++) a = a.map((p, i) => (i && i < a.length - 1 ? p.map((v, d) => (a[i - 1][d] + 2 * v + a[i + 1][d]) / 4) : p)); return a; }

/** Lays a cord of radius r along [x, y] places: it rests on what it crosses, spans small dips and never cuts in. */
export function lay(R, flat, r) {
  const d = Math.max(r * 0.8, 0.012), p = even(flat, d), ground = p.map(([x, y], i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1]]), n = [-t[1], t[0]]; return Math.max(R.at(x, y), R.at(x + n[0] * r * 0.7, y + n[1] * r * 0.7) - r * 0.5, R.at(x - n[0] * r * 0.7, y - n[1] * r * 0.7) - r * 0.5); });
  let z = ground.slice(); for (let k = 0; k < 6; k++) z = z.map((v, i) => Math.max(ground[i], ((z[i - 1] ?? v) + 2 * v + (z[i + 1] ?? v)) / 4)); // pulled tight, but always on top
  return p.map(([x, y], i) => { const n = R.normal(x, y, 0.03); return [x + n[0] * r * 0.72, y + n[1] * r * 0.72, z[i] + r * 0.72 * Math.max(0.6, n[2])]; });
}
/** A thread pulled tight from A to B: it rests on the highest ridges only and hangs a little between them. floor(x, y): where the land is. */
export function taut(A, B, floor, n = 160) {
  const hull = []; for (let i = 0; i <= n; i++) { const x = lerp(A[0], B[0], i / n), y = lerp(A[1], B[1], i / n), p = [i / n, i === 0 ? A[2] : i === n ? B[2] : floor(x, y) + 0.05, x, y]; while (hull.length > 1) { const [u, v] = hull.slice(-2); if ((v[0] - u[0]) * (p[1] - u[1]) - (v[1] - u[1]) * (p[0] - u[0]) >= 0) hull.pop(); else break; } hull.push(p); }
  const line = []; for (let k = 1; k < hull.length; k++) { const [u, v] = [hull[k - 1], hull[k]], w = Math.hypot(v[2] - u[2], v[3] - u[3]), c = Math.max(2, Math.ceil(w / 0.03)); for (let i = k === 1 ? 0 : 1; i <= c; i++) { const f = i / c; line.push([lerp(u[2], v[2], f), lerp(u[3], v[3], f), lerp(u[1], v[1], f) - Math.min(0.05, w * 0.012) * 4 * f * (1 - f)]); } } return line;
}
/** A line as n points at even steps. */
export function spaced(pts, n) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1]))); let i = 1; return Array.from({ length: n }, (_, k) => { const s = (cum.at(-1) * k) / (n - 1); while (i < cum.length - 1 && cum[i] < s) i++; const f = clamp((s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1)); return pts[i - 1].map((v, q) => lerp(v, pts[i][q], f)); }); }
/** Three plies wound round each other, so a cord near the camera looks like one. */
export function wind(line, r, turns = 7) {
  const p = even(line, Math.min(r * 0.75, 0.02)), out = [[], [], []]; let s = 0;
  p.forEach((c, i) => { const t = unit(sub(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)])), side = unit(cross(t, [0, 0, 1])), up = cross(side, t); if (i) s += len(sub(c, p[i - 1])); for (let k = 0; k < 3; k++) { const a = (s / (r * turns)) * Math.PI * 2 + (k * Math.PI * 2) / 3; out[k].push(add(add(c, side, Math.cos(a) * r * 0.5), up, Math.sin(a) * r * 0.5)); } });
  return out;
}
/** Splits a line into parts that each grow at an even pace, so that the whole follows any pace: when(s) gives the time at which a share s is reached. */
export function paced(pts, when, parts = 16) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + len(sub(pts[i], pts[i - 1]))); const total = cum.at(-1), at = (s) => { const d = s * total; let i = 1; while (i < cum.length - 1 && cum[i] < d) i++; const f = (d - cum[i - 1]) / (cum[i] - cum[i - 1] || 1); return { i, p: pts[i - 1].map((v, k) => lerp(v, pts[i][k], clamp(f))) }; }, out = [];
  for (let k = 0; k < parts; k++) { const a = at(k / parts), b = at((k + 1) / parts), t0 = when(k / parts), t1 = when((k + 1) / parts), inner = pts.slice(a.i, b.i).filter((p) => len(sub(p, a.p)) > 1e-5 && len(sub(p, b.p)) > 1e-5); out.push({ points: [a.p, ...inner, b.p], start: t0, grow: Math.max(1e-3, t1 - t0) }); }
  return out;
}
export { Film, camera, keys, smooth, Grid, blur, clamp, distance, ease, lerp, sub, add, len, unit, cross };

/** How steep the steepest tenth of the land begins to be, as rise over run, on slopes that can be seen from across a table. */
export function steepness(L) { const g = blur(resize(L.h, 240, Math.round((240 * (L.h.h - 1)) / (L.h.w - 1))), 1), run = (L.km[0] * 1000) / 239, a = []; for (let j = 1; j < g.h - 1; j++) for (let i = 1; i < g.w - 1; i++) { const k = j * g.w + i; a.push(Math.hypot(g.d[k + 1] - g.d[k - 1], g.d[k + g.w] - g.d[k - g.w]) / 2 / run); } a.sort((x, y) => x - y); return Math.max(0.02, a[Math.floor(a.length * 0.9)]); }
/** How high the land stands on the table: enough to feel it, but no row of teeth. k: units for a kilometre. */
export const standing = (L, k, S, sheet) => { const natural = ((L.hi - L.lo) / 1000) * k; return Math.min(2.45, Math.max(0.5, natural * 1.5, Math.min(1.5, natural * 6)), Math.max(0.5, natural * (1.35 / steepness(L)))) * S.land.height * (S.look.tall ?? 1) * (sheet.tall ? 0.92 : 1); };
