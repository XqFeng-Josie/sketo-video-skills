// Where a camera stands, what it has in its picture and what the land hides from it.
import { camera } from "./blend/scene.mjs";
import { lerp } from "./grid.mjs";

export const rad = Math.PI / 180, LAND_UP = 0.036, mix3 = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)); // the printed land lies this far above the table
/** Where a camera stands that looks at `at` from d away, az degrees round from the front and el degrees up. */
export const stand = ({ at, d, az, el, lens }) => ({ loc: [at[0] + d * Math.sin(az * rad) * Math.cos(el * rad), at[1] - d * Math.cos(az * rad) * Math.cos(el * rad), at[2] + d * Math.sin(el * rad)], look: at, lens });
/** The nearest view from az, el that has all the points inside the picture. pad: free room left, top, right, bottom, as shares; top: what is left over goes below. */
export function fit(points, { az, el, lens, size, pad = [0.05, 0.05, 0.05, 0.05], near = 0, top = false }) {
  let at = [0, 1, 2].map((k) => (Math.min(...points.map((p) => p[k])) + Math.max(...points.map((p) => p[k]))) / 2), d = 12; const box = () => { const see = camera(stand({ at, d, az, el, lens }), size), q = points.map(see); return q.some((p) => p.behind) ? null : [Math.min(...q.map((p) => p.x)), Math.min(...q.map((p) => p.y)), Math.max(...q.map((p) => p.x)), Math.max(...q.map((p) => p.y))]; };
  for (let k = 0; k < 60; k++) { const b = box(); if (!b) { d *= 1.5; continue; } const w = 1 - pad[0] - pad[2], h = 1 - pad[1] - pad[3], grow = Math.max((b[2] - b[0]) / w, (b[3] - b[1]) / h), half = 18 / lens, hw = size[0] >= size[1] ? half : (half * size[0]) / size[1], hh = size[0] >= size[1] ? (half * size[1]) / size[0] : half, ox = (b[0] + b[2]) / 2 - (pad[0] + 1 - pad[2]) / 2, oy = top ? Math.max(b[1] - pad[1], b[3] - 1 + pad[3]) : (b[1] + b[3]) / 2 - (pad[1] + 1 - pad[3]) / 2, right = [Math.cos(az * rad), Math.sin(az * rad)], fwd = [-Math.sin(az * rad), Math.cos(az * rad)], mx = ox * 2 * hw * d, my = (-oy * 2 * hh * d) / Math.sin(el * rad); at = [at[0] + right[0] * mx * 0.8 + fwd[0] * my * 0.8, at[1] + right[1] * mx * 0.8 + fwd[1] * my * 0.8, at[2]]; d = Math.max(near, d * lerp(1, grow, 0.8)); if (Math.abs(ox) < 4e-4 && Math.abs(oy) < 4e-4 && (Math.abs(grow - 1) < 6e-4 || d === near)) break; }
  return { at, d, az, el, lens };
}
const STEPS = Array.from({ length: 58 }, (_, i) => ((i + 2) / 60) ** 1.6); // close together near the point, where a small ridge already hides it
/** Is a point hidden behind the land, seen from loc? */
export function hidden(R, sheet, loc, p) { const [mw, mh] = sheet.win; const X = mw / 2, Y = mh / 2, dx = loc[0] - p[0], dy = loc[1] - p[1], dz = loc[2] - p[2]; for (let i = 0; i < STEPS.length; i++) { const k = STEPS[i], z = p[2] + dz * k; if (z > 4) return false; const x = p[0] + dx * k, y = p[1] + dy * k; if (x < X && x > -X && y < Y && y > -Y && z < R.at(x, y) + LAND_UP) return true; } return false; }
/** What share of a paper with these four corners the land leaves free. */
export function open(R, sheet, loc, [a, b, c, d]) { let n = 0; for (let j = 0; j <= 4; j++) for (let i = 0; i <= 8; i++) { const u = i / 8, w = j / 4, at = (k) => (a[k] + (b[k] - a[k]) * u) * (1 - w) + (d[k] + (c[k] - d[k]) * u) * w; if (!hidden(R, sheet, loc, [at(0), at(1), at(2)])) n++; } return n / 45; }
/** What share of the picture shows nothing but the table. */
export function bare(cam, size, sheet) {
  const { loc, look } = stand(cam), un = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); }, f = un(look.map((v, i) => v - loc[i])), r = un([f[1], -f[0], 0]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], half = 18 / cam.lens, hw = size[0] >= size[1] ? half : (half * size[0]) / size[1], hh = size[0] >= size[1] ? (half * size[1]) / size[0] : half; let n = 0;
  for (let j = 0; j < 12; j++) for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 5 - 1) * hw, b = (1 - (j + 0.5) / 6) * hh, d = f.map((v, k) => v + r[k] * a + u[k] * b), t = d[2] < 0 ? -loc[2] / d[2] : -1, x = loc[0] + d[0] * t, y = loc[1] + d[1] * t; if (t < 0 || x < sheet.left || x > sheet.right || y < sheet.low || y > sheet.high) n++; } return n / 120;
}
/** What share of a line can be seen: not behind a hill and inside the picture. */
export function share(R, sheet, cam, pts, size = null) { const loc = stand(cam).loc, see = size && camera(stand(cam), size); let n = 0; for (const p of pts) { const q = [p[0], p[1], p[2] + 0.02], s = see?.(q); if (s && (s.behind || s.x < 0.01 || s.x > 0.99 || s.y < 0.01 || s.y > 0.99)) continue; if (!hidden(R, sheet, loc, q)) n++; } return n / (pts.length || 1); }
/** What a moment's light does to the sun of the look: how much lower it stands, and how far it has gone round. */
export const BENT = { day: { low: 1, turn: 0 }, dawn: { low: 0.62, turn: 16 }, dusk: { low: 0.6, turn: -18 }, night: { low: 1.15, turn: 24 }, storm: { low: 1.5, turn: 0 } };
/** Where the sun of a look stands once it has been bent. */
export const sunAt = ([x, y, z], { low, turn }) => { const c = Math.cos(turn * rad), s = Math.sin(turn * rad); return [x * c - y * s, x * s + y * c, z * low]; };
const GRID = [0.06, 0.28, 0.5, 0.72, 0.94].flatMap((u) => [0.15, 0.5, 0.85].map((v) => [u, v]));
/** What share of one upright paper lies in the shadow of another. Both are four corners, the upper left one first; sun: the direction the light comes from. */
export function shaded(on, by, sun) {
  const v = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], u = v(by[1], by[0]), h = by[0][2] - by[3][2], n = [-u[1], u[0]], d = n[0] * sun[0] + n[1] * sun[1], l = u[0] ** 2 + u[1] ** 2; if (Math.abs(d) < 1e-6 || !(h > 0)) return 0;
  const e = v(on[1], on[0]), g = v(on[3], on[0]); let hit = 0; for (const [a, b] of GRID) { const p = [0, 1, 2].map((k) => on[0][k] + e[k] * a + g[k] * b), k = ((by[0][0] - p[0]) * n[0] + (by[0][1] - p[1]) * n[1]) / d; if (k < 0.004) continue; const x = p[0] + sun[0] * k - by[0][0], y = p[1] + sun[1] * k - by[0][1], at = (x * u[0] + y * u[1]) / l, z = by[0][2] - (p[2] + sun[2] * k); if (at > 0 && at < 1 && z > 0 && z < h) hit++; } return hit / GRID.length;
}
/** The printed texts that the edge of a picture cuts, and those that are whole in it. texts: { what, box: [x0, y0, x1, y1] } on the sheet. A text that is wholly outside is neither. pad: how far from the edge both have to be. */
export function edges(texts, cam, size, pad = 0) {
  const see = camera(cam.loc ? cam : stand(cam), size), cut = [], whole = [], M = 0.004 + pad, O = -pad, I = 1 + pad, corners = ([a, b, c, d]) => [see([a, b, 0.05]), see([c, b, 0.05]), see([c, d, 0.05]), see([a, d, 0.05])];
  const meets = (q) => { if (["x", "y"].some((k) => q.every((p) => p[k] <= O) || q.every((p) => p[k] >= I))) return false; for (let i = 0; i < 4; i++) { const u = q[i], v = q[(i + 1) % 4], w = q[(i + 2) % 4], side = (x, y) => (v.x - u.x) * (y - u.y) - (v.y - u.y) * (x - u.x), s = Math.sign(side(w.x, w.y)); if ([[O, O], [I, O], [O, I], [I, I]].every((p) => side(...p) * s <= 0)) return false; } return true; }; // apart if all of the picture lies beyond one of its sides
  for (const { what, box } of texts) {
    const q = corners(box), [a, b, c, d] = box; if (q.every((p) => p.behind)) continue; if (q.every((p) => !p.behind && p.x > M && p.x < 1 - M && p.y > M && p.y < 1 - M)) { whole.push(what); continue; }
    // a text that runs on under the camera is looked at in small pieces
    if (q.some((p) => p.behind) ? Array.from({ length: 48 }, (_, i) => corners([lerp(a, c, (i % 12) / 12), lerp(b, d, Math.floor(i / 12) / 4), lerp(a, c, ((i % 12) + 1) / 12), lerp(b, d, (Math.floor(i / 12) + 1) / 4)])).some((p) => p.every((x) => !x.behind) && meets(p)) : meets(q)) cut.push(what);
  } return { cut, whole };
}
