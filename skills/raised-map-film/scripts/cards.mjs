// Land as a stack of colored card: every step of height is a sheet cut along its contour line.
import { clamp, lerp, smooth } from "./stage.mjs";
import { Grid, blur, resize } from "./grid.mjs";
import { LAND_UP } from "./view.mjs";
import { tints } from "./print.mjs";
import { mixRgb, toHex } from "./sketo-lint/color.mjs";

/** The part of a field at or above `v`: flat faces and the outline as pairs of points, both in grid counts. */
export function above(g, v) {
  const { w, h, d } = g, tops = [], rim = [], X = (a, b, i, j, k, l) => { const f = clamp((v - a) / (b - a || 1e-9), 0.001, 0.999); return [lerp(i, k, f), lerp(j, l, f)]; };
  for (let j = 0; j < h - 1; j++) { let run = -1; const flush = (i) => { if (run >= 0) { tops.push([[run, j], [i, j], [i, j + 1], [run, j + 1]]); run = -1; } };
    for (let i = 0; i < w - 1; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], z = c.map(([a, b]) => d[b * w + a]), on = z.map((q) => q >= v), n = on.filter(Boolean).length; if (n === 4) { if (run < 0) run = i; continue; } flush(i); if (!n) continue;
      const poly = [], cut = []; for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; if (on[k]) poly.push(c[k]); if (on[k] !== on[m]) { const p = X(z[k], z[m], ...c[k], ...c[m]); poly.push(p); cut.push([p, on[k]]); } }
      if (cut.length === 2) { const [a, b] = cut[0][1] ? [cut[0][0], cut[1][0]] : [cut[1][0], cut[0][0]]; rim.push([a, b]); tops.push(poly); }
      else if (cut.length === 4) { for (let k = 0; k < 4; k++) if (on[k]) { const p = X(z[k], z[(k + 3) % 4], ...c[k], ...c[(k + 3) % 4]), q = X(z[k], z[(k + 1) % 4], ...c[k], ...c[(k + 1) % 4]); tops.push([p, c[k], q]); rim.push([q, p]); } }
    } flush(w - 1); }
  for (let i = 0; i < w - 1; i++) for (const [j, s] of [[0, 1], [h - 1, -1]]) { const a = d[j * w + i] >= v, b = d[j * w + i + 1] >= v; if (a && b) rim.push(s > 0 ? [[i + 1, j], [i, j]] : [[i, j], [i + 1, j]]); } for (let j = 0; j < h - 1; j++) for (const [i, s] of [[0, 1], [w - 1, -1]]) { const a = d[j * w + i] >= v, b = d[(j + 1) * w + i] >= v; if (a && b) rim.push(s > 0 ? [[i, j], [i, j + 1]] : [[i, j + 1], [i, j]]); }
  return { tops, rim };
}

/** Turns smooth heights into steps, once, before anything is laid on them. Dry land is always at least one card high, so the first cut is the shore. */
export function terrace(R, tall, sea, count = 14) {
  const { w, h } = R.z, dz = tall / count, soft = blur(R.z, w / 150), dry = blur(sea ? resize(sea, w, h).map((v) => 1 - v) : new Grid(w, h).map(() => 1), w / 330); R.z.d.forEach((_, k) => { R.z.d[k] = dry.d[k] < 0.5 ? 0 : dz * (1 + Math.floor(soft.d[k] / dz + 1e-6)); }); return Object.assign(R, { soft, dry, dz });
}
const inRing = (r, x, y) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on; };

export function cards(film, { R, sheet, look, F, rise, lakes = [] }) {
  const [mw, mh] = sheet.win, W = 620, H = Math.round((W * mh) / mw), g = resize(R.soft, W, H), dry = resize(R.dry, W, H), lut = tints(look.print.land, 256), top = R.z.range()[1], n = Math.round(top / R.dz), X = ([a, b]) => [(a / (W - 1) - 0.5) * mw, (0.5 - b / (H - 1)) * mh], span = F.rise ? F.rise[1] - F.rise[0] : 0, wet = look.print.sea[0][1];
  film.material("cut", { color: mixRgb(look.sheet, "#c9b48c", 0.1), rough: 0.95, spec: 0.1 }); const paper = (id, color) => film.material(id, { color, rough: 0.94, spec: 0.12, vary: { scale: 7, amount: 0.03 }, bump: { scale: 120, strength: 0.12, distance: 0.008 } });
  const up = (k) => (t) => (F.rise ? smooth((t - F.rise[0] - (k / (n + 1)) * span * 0.45) / (span * 0.55)) : rise(t)), lift = (k, more = 0) => (t) => [0, 0, lerp(LAND_UP + 0.002 * k, k * R.dz + LAND_UP, up(k)(t)) + more], flat = (id, tops, material, parent) => { const pos = [], face = []; for (const t of tops) { const ids = t.map((p) => { pos.push(...X(p), 0); return pos.length / 3 - 1; }); for (let i = 2; i < ids.length; i++) face.push(ids[0], ids[i], ids[i - 1]); } if (face.length) film.mesh(id, { positions: pos, faces: face, material, parent, smooth: false }); return face.length; };
  for (let k = 0; k <= n; k++) {
    const { tops, rim } = k < 2 ? above(k ? dry : dry.map(() => 1), k ? 0.5 : 0) : above(g.map((v, i) => (dry.d[i] < 0.5 ? 0 : v)), (k - 1) * R.dz); if (!tops.length) continue;
    const q = k ? Math.round(((k - 1) / Math.max(1, n - 1)) * 255) * 3 : 0; if (k) paper(`card${k}`, toHex([lut[q], lut[q + 1], lut[q + 2]])); film.add({ id: `layer${k}`, kind: "group", loc: lift(k) }); if (k) flat(`top${k}`, tops, `card${k}`, `layer${k}`); else film.add({ id: "sea", kind: "plane", size: [mw, mh], material: "card0", parent: "layer0" });
    const wp = [], wf = [], thick = k ? R.dz : 0.03; for (const [a, b] of rim) { const i = wp.length / 3; wp.push(...X(a), 0, ...X(b), 0, ...X(b), -thick, ...X(a), -thick); wf.push(i, i + 1, i + 2, i + 3); } if (wf.length) film.mesh(`rim${k}`, { positions: wp, faces: wf, sides: 4, material: "cut", parent: `layer${k}`, smooth: false });
  }
  if (lakes.length) paper("lake", look.print.lake ?? wet); lakes.forEach((rings, i) => { // a lake is a piece of the sea's card laid on top
    const all = rings.flat(), mid = [0, 1].map((k) => all.reduce((s, p) => s + p[k], 0) / all.length), k = Math.max(1, Math.round(R.at(...mid) / R.dz)), m = new Grid(W, H); for (let j = 0, q = 0; j < H; j++) for (let a = 0; a < W; a++, q++) { const [x, y] = X([a, j]); m.d[q] = rings.some((r) => inRing(r, x, y)) ? 1 : 0; } const { tops } = above(blur(m, 1.6), 0.5); if (!tops.length) return; film.add({ id: `pond${i}`, kind: "group", loc: lift(k, 0.006) }); flat(`lake${i}`, tops, "lake", `pond${i}`); });
}
