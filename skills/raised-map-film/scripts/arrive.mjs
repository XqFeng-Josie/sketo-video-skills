// How things come in: pins from above the picture, the last pieces of a film from outside it with their shadows. The film is drawn from these functions, and the checks and tests look at the same ones.
import { camera, smooth } from "./blend/scene.mjs";
import { flagBox, pose } from "./flags.mjs";
import { clamp, ease } from "./grid.mjs";
import { BENT, rad, sunAt } from "./view.mjs";

const FPS = 24, spun = ([x, y, z], [a, b, c]) => { const [ca, sa, cb, sb, cc, sc] = [a, b, c].flatMap((v) => [Math.cos(v), Math.sin(v)]), y1 = y * ca - z * sa, z1 = y * sa + z * ca, x2 = x * cb + z1 * sb, z2 = z1 * cb - x * sb; return [x2 * cc - y1 * sc, x2 * sc + y1 * cc, z2]; }; // turned round x, then y, then z, as the renderer does it
/** Whether all the points lie beyond one edge of the picture. */
export const outside = (q, m = 0.012) => q.every((p) => !p.behind) && (q.every((p) => p.x < -m) || q.every((p) => p.x > 1 + m) || q.every((p) => p.y < -m) || q.every((p) => p.y > 1 + m));
/** Where the shadow of a point falls on something as high as h. */
export const shadow = (p, sun, h) => p.map((v, i) => v - (sun[i] * (p[2] - h)) / sun[2]);
const first = (t) => Math.ceil(t * FPS - 1e-6) / FPS;
/** How a pin comes down on its place. It lands at the same time from any height; a higher start, where the camera looks from high up, leaves earlier. */
export function fall(F, f, size) {
  const lands = f.t + 0.3, z = (high, from) => (t) => high * (1 - clamp((t - from) / (lands - from)) ** 2), out = (t, up) => outside([...(f.paper && f.open == null ? flagBox(f, t) : []), [...f.at, f.z - 0.06], [...f.at, f.z + pose(f, t).pole + (f.sign ? 0 : 0.1)]].map((p) => camera(F.see(t), size)([p[0], p[1], p[2] + up])), 0.002);
  for (let high = 1.9; high < 12; high += 0.1) {
    let from = lands - 0.3 * Math.sqrt(high / 1.9); const seen = () => { const at = z(high, from); let n = 0; for (let t = first(from); t < lands; t += 1 / FPS) if (!out(t, at(t))) n++; return n; }, clear = () => out(first(from), z(high, from)(first(from)));
    if (high > 1.95) while (seen() < 4 && from > f.t - 0.5) from -= 1 / FPS; // it has to be seen falling
    if (clear()) return { from, z: z(high, from) };
  }
  return { from: f.t, z: z(1.9, f.t) };
}
const sunOf = (F, from, t) => sunAt(from, BENT[[...F.lights].sort((a, b) => a[0] - b[0]).filter((l) => l[0] <= t).at(-1)?.[1] ?? "day"]);

/**
 * The way of one piece. at, rot: where it ends up. box: its outermost points, seen from there. t, lands: seconds.
 * laid: it is carried in flat over the sheet, `lift` above it, and put down. Otherwise it hangs, and is let down from above.
 */
export function arrive(F, sheet, sun, { at, rot, box, t, lands, laid = false, lift = 0, tilt = [0, 0, 0], press = false }) {
  const t0 = Math.ceil(t * FPS - 1e-6) / FPS, view = F.see(t0), see = camera(view, sheet.size), light = sunOf(F, sun, t0), a = view.az * rad, e = Math.atan2(view.loc[2] - view.look[2], Math.hypot(view.loc[0] - view.look[0], view.loc[1] - view.look[1])), flat = (g) => [Math.sin(a + g * rad), -Math.cos(a + g * rad), 0], up = [-Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e), Math.cos(e)];
  const ways = laid ? [0, 25, -25, 50, -50, 75, -75, 90, -90].map((g) => [flat(g), 1 + Math.abs(g) * 0.004]) : [[[0, 0, 1], 1], [up, 1.05], ...[0.5, -0.5, 1, -1].map((s) => [up.map((v, i) => v + s * [Math.cos(a), Math.sin(a), 0][i]), 1.25 + Math.abs(s) * 0.2])];
  let way = null, far = 0; const q = (t) => clamp((t - t0) / (lands - t0)), slide = (x) => 1 - ease(x / (press ? 0.85 : 1)), high = (x) => (press ? 1 - clamp((x - 0.45) / 0.55) ** 2 : (1 - x) ** 1.5);
  const place = (x, w = way, d = far) => ({ loc: at.map((v, i) => v + w[i] * d * slide(x) + (i === 2 ? lift * high(x) : 0)), rot: rot.map((v, i) => v + tilt[i] * high(x)) }), points = ({ loc, rot }) => box.map((p) => spun(p, rot).map((v, i) => v + loc[i])), away = (w, d) => { const p = points(place(0, w, d)); return outside(p.map(see)) ? ([0, 0.6, 1.4].every((h) => outside(p.map((v) => see(shadow(v, light, Math.min(h, v[2]))), 0.02))) ? 2 : 1) : 0; };
  /** How far the piece moves across the picture from one frame to the next, at most: one that comes past close to the camera is a blur. */
  const haste = (w, d) => { let most = 0, was = null; for (let k = Math.round(t0 * FPS); k <= Math.ceil(lands * FPS); k++) { const now = points(place(q(k / FPS), w, d)).map(camera(F.see(k / FPS), sheet.size)); if (was && !outside(now, 0)) most = Math.max(most, ...now.map((p, i) => (p.behind || was[i].behind ? 1 : Math.hypot(p.x - was[i].x, p.y - was[i].y)))); was = now; } return most; };
  // a short and quiet way out of the picture; if possible one on which the shadow is out of it as well
  for (const need of [2, 1]) { let best = null; for (const [w, k] of ways) for (let d = 0; d <= 16; d += 0.2) if (away(w, d) >= need) { const cost = d * k * (1 + Math.max(0, haste(w, d) - 0.09) * 14); if (!best || cost < best.cost) best = { w, d, cost }; break; } if (best) { way = best.w; far = best.d; break; } } way ??= ways[0][0];
  return { t: t0, lands, far, show: (t) => t >= t0 - 1e-6, loc: (t) => place(q(t)).loc, rot: (t) => place(q(t)).rot, corners: (t) => points(place(q(t))), shade: (t) => points(place(q(t))).map((p) => shadow(p, light, 0)) };
}
/** The board at a summit is fixed to its pole and unfolds from behind it: at first it is no wider than the pole. */
export const unfold = (E, t) => { const a = clamp((t - E.t) / 0.7); return Math.max(0.02 / E.w, 1 - (1 - a) ** 3 * Math.cos(a * 2)); };

const flat = (w, h) => [[-w / 2, h / 2, 0], [w / 2, h / 2, 0], [w / 2, -h / 2, 0], [-w / 2, -h / 2, 0]];
/** Every loose piece that comes in at the end of a film. fold: how high the sheet lies at a place. */
export function pieces({ S, T, F, sheet, turns = [], fold = () => 0 }) {
  const E = F.ending, sun = S.look.sun.from, q = T.slip, high = (q) => Math.max(...[-0.5, 0, 0.5].flatMap((a) => [-0.5, 0.5].map((b) => fold(q.at[0] + a * q.w, q.at[1] + b * q.h)))) + 0.05, go = (o) => arrive(F, sheet, sun, { t: E.t, lands: E.lands, ...o }); let last = null;
  if (q && E.form === "slip") last = go({ at: [...q.at, high(q)], rot: [0, 0, -0.012], box: flat(q.w, q.h), laid: true, lift: 1.1, tilt: [0.4, 0, -0.2] });
  if (q && E.form === "stamps") last = go({ at: [...q.at, high(q)], rot: [0, 0, 0.014], box: flat(q.w, q.h), laid: true, press: true, lift: 0.9, tilt: [0.18, 0, 0.12] });
  if (["bib", "knot"].includes(E.form)) { const f = E.fore ?? 0.075, x = E.w / 2; last = go({ at: [...E.at, E.z], rot: [0, 0, E.yaw], box: [[0, 0, 0.05], [-x, -f, -E.rope], [x, -f, -E.rope], [x, -f, -E.rope - E.h], [-x, -f, -E.rope - E.h]] }); }
  const stamps = (F.stamps ?? []).map((s, i) => { const { at, w, h } = sheet.cells[i]; return arrive(F, sheet, sun, { at: [...at, 0.042 + fold(...at)], rot: [0, 0, turns[i] ?? 0], box: flat(w, h), t: s.t - 0.35, lands: s.t + 0.28, laid: true, press: true, lift: 0.8, tilt: [0.2, 0, 0.25] }); });
  return { last, stamps };
}
/** What has words and comes by itself, at the first picture that shows it: how much of its paper stands in the picture already. A paper that unfolds in its place may begin with a strip. */
export function entrances({ S, T, F, sheet }) {
  const list = [], share = (q, t) => { const see = camera(F.see(t), sheet.size); let n = 0; for (let i = 0; i <= 12; i++) for (let k = 0; k <= 6; k++) { const [u, v] = [i / 12, k / 6], p = see([0, 1, 2].map((c) => (q[0][c] * (1 - u) + q[1][c] * u) * (1 - v) + (q[3][c] * (1 - u) + q[2][c] * u) * v)); if (!p.behind && p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1) n++; } return n / 91; };
  for (const f of F.flags) { if (!f.paper) continue; const name = `the flag "${f.flag ?? f.small}"`; if (f.open != null) { const t = first(f.open); list.push({ what: name, t, unfolds: true, share: smooth((t - f.open) / 0.38) * share(flagBox(f, t), t) }); } else { const d = fall(F, f, sheet.size), t = first(d.from); list.push({ what: name, t, share: share(flagBox(f, t).map((p) => [p[0], p[1], p[2] + d.z(t)]), t) }); } }
  const { last, stamps } = pieces({ S, T, F, sheet }); for (const [p, what] of [[last, "the closing line"], ...stamps.map((p) => [p, "a stamp"])]) if (p) list.push({ what, t: p.t, share: share(p.corners(p.t).slice(-4), p.t) });
  if (F.ending.form === "summit") { const t = first(F.ending.t); list.push({ what: "the closing board", t, unfolds: true, share: unfold(F.ending, t) * share(F.ending.box(), t) }); }
  return list;
}
