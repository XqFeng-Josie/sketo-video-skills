// Every kind of stitch, sewn the way a hand does it. One unit is about two centimeters of cloth, so two
// strands of cotton are 0.03 wide whatever the size of the picture: a small flower gets fewer stitches, not thinner ones.
import { TAU, box, clamp, dist, headings, insideOf, lengthOf, lerp, mixP, offset, rad, rng, runsIn, walk } from "./geo.mjs";

export const THREAD = 0.0172, GAP = 0.0252;
export const KINDS = ["satin", "shade", "fill", "leaf", "stem", "split", "back", "chain", "running", "knots", "knot-line", "seed", "cross", "couch", "coil", "straight", "loops", "rose", "blanket"];

/** The cloth remembers how high the thread lies everywhere, so whatever is sewn later passes over it. */
export class Cloth {
  constructor({ w = 18, h = 18, seed = 1, weight = 1 } = {}) {
    Object.assign(this, { w, h, weight, r: THREAD * weight, gap: GAP * weight, cell: 0.02, chance: rng(seed), sewn: [] });
    this.nx = Math.ceil(w / this.cell); this.ny = Math.ceil(h / this.cell); this.top = new Float32Array(this.nx * this.ny); this.now = new Float32Array(this.nx * this.ny); this.even = new Float32Array(this.nx * this.ny); this.dirty = [];
  }
  at(x, y) { const i = Math.floor((x + this.w / 2) / this.cell), j = Math.floor((y + this.h / 2) / this.cell); return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? 0 : this.top[j * this.nx + i]; }
  mark(x, y, z, r) { const c = this.cell, i0 = Math.max(0, Math.round((x - r + this.w / 2) / c)), i1 = Math.min(this.nx - 1, Math.floor((x + r + this.w / 2) / c)), j0 = Math.max(0, Math.round((y - r + this.h / 2) / c)), j1 = Math.min(this.ny - 1, Math.floor((y + r + this.h / 2) / c)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * this.nx + i; if (z > this.now[k]) { this.now[k] = z; this.dirty.push(k); } } }
  ground(x, y) { const i = Math.floor((x + this.w / 2) / this.cell), j = Math.floor((y + this.h / 2) / this.cell); return i < 0 || j < 0 || i >= this.nx || j >= this.ny ? 0 : this.even[j * this.nx + i]; }
  /** What was sewn since the last call lies still now; the next stitches go over it, a little evened out so that neighbors lie level. */
  settle() {
    if (!this.dirty.length) return; const { nx, ny, top, even } = this; let x0 = nx, x1 = 0, y0 = ny, y1 = 0; for (const k of this.dirty) { top[k] = this.now[k]; const x = k % nx, y = (k / nx) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } this.dirty = [];
    const R = 3; x0 = Math.max(R, x0 - R); x1 = Math.min(nx - 1 - R, x1 + R); y0 = Math.max(R, y0 - R); y1 = Math.min(ny - 1 - R, y1 + R); const w = x1 - x0 + 1, half = new Float32Array(w * (y1 - y0 + 1 + 2 * R)), P = (v) => v * v;
    for (let y = y0 - R; y <= y1 + R; y++) for (let x = x0; x <= x1; x++) { let s = 0; for (let k = -R; k <= R; k++) s += P(top[y * nx + x + k]); half[(y - y0 + R) * w + x - x0] = s; } // the mean of squares leans toward the high threads
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { let s = 0; for (let k = -R; k <= R; k++) s += half[(y - y0 + R + k) * w + x - x0]; even[y * nx + x] = Math.sqrt(s / P(2 * R + 1)); }
  }

  /** One stitch along p. up: heights of its own (loops and knots); otherwise it is pulled tight over what is there. */
  stitch(thread, p, { r = this.r, lift = 0.03, up, puff = 0, thin = 0.3, kind = "satin", tail, over } = {}) {
    const L = lengthOf(p); if (!(L > r * 0.6)) return null;
    let q = p, z;
    if (up) { const b = Math.max(...p.map(([x, y]) => this.at(x, y))) * 0.92; z = up.map((v) => b + v); }
    else {
      const n = p.length === 2 ? clamp(Math.ceil(L / 0.09) + 3, 4, 10) : p.length - 1; if (p.length === 2) q = Array.from({ length: n + 1 }, (_, i) => mixP(p[0], p[1], i / n));
      const m = q.length - 1, s = q.map((_, i) => i / m), ground = q.map(([x, y], i) => (over ? Math.max(this.at(x, y), this.ground(x, y)) : i === 0 || i === m ? Math.min(this.at(x, y), this.ground(x, y)) * 0.85 - 0.012 : this.ground(x, y)));
      z = ground.slice(); // tight over the bumps: the upper hull of what lies beneath
      const hull = [0]; for (let i = 1; i <= m; i++) { while (hull.length > 1) { const a = hull.at(-2), b = hull.at(-1); if ((ground[b] - ground[a]) * (s[i] - s[a]) <= (ground[i] - ground[a]) * (s[b] - s[a])) hull.pop(); else break; } hull.push(i); }
      for (let k = 1; k < hull.length; k++) for (let i = hull[k - 1]; i <= hull[k]; i++) z[i] = lerp(ground[hull[k - 1]], ground[hull[k]], (i - hull[k - 1]) / (hull[k] - hull[k - 1]));
      const high = lift * (over ? 1 : Math.min(1, 0.35 + L * 1.1)); z = z.map((v, i) => { const k = Math.sqrt(Math.sin(Math.PI * s[i])) || 0; return v + (high + r * 0.5) * k + (typeof puff === "function" ? puff(...q[i]) : 0); });
    }
    if (!up) for (let k = 0; k < 2; k++) z = z.map((v, i) => (i && i < z.length - 1 ? Math.max(v - r, (z[i - 1] + 2 * v + z[i + 1]) / 4) : v)); // no kinks
    const pts = q.map(([x, y], i) => [x, y, z[i]]); for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.ceil(dist(a, b) / this.cell)); for (let k = i === 1 ? 0 : 1; k <= n; k++) this.mark(lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), lerp(a[2], b[2], k / n) + r * 0.7, r); }
    const st = { thread, pts, r, thin, kind, len: L, ...(tail ? { tail } : {}) }; this.sewn.push(st); return st;
  }
}

// ---- the way the threads run

/** Lines that fill a shape side by side. flow: { angle } | { guide } (they follow a line) | { fan } (they come out of a point) */
function lines(inside, flow, gap) {
  const b = inside.box, out = [];
  if (flow.fan) {
    const [px, py] = flow.fan, far = Math.max(...[[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]].map((p) => dist(p, flow.fan))), edge = flow.reach ?? far, two = Math.ceil(Math.log2((TAU * edge) / gap)), n = 2 ** two, step = TAU / n;
    const from = flow.from ?? Math.atan2(b.cy - py, b.cx - px) + Math.PI; /* it begins behind the shape, so no petal is sewn from both ends */ for (let i = 0; i < n; i++) { const a = from + i * step, level = i === 0 ? 0 : Math.min(two, Math.log2(i & -i)), r0 = i === 0 ? 0 : (gap * 0.72) / (step * 2 ** (level + 1)); const N = Math.max(3, Math.ceil((far - r0) / 0.03)), l = []; if (r0 >= far) continue; for (let k = 0; k <= N; k++) { const q = lerp(r0, far, k / N); l.push([px + Math.cos(a) * q, py + Math.sin(a) * q]); } out.push(l); }
    return out;
  }
  if (flow.guide) {
    const g = walk(flow.guide, 0.03), ext = 1.5, h = headings(g), a = g[0], z = g.at(-1), more = [...Array.from({ length: Math.ceil(ext / 0.03) }, (_, i) => { const d = (Math.ceil(ext / 0.03) - i) * 0.03; return [a[0] - h[0][0] * d, a[1] - h[0][1] * d]; }), ...g, ...Array.from({ length: Math.ceil(ext / 0.03) }, (_, i) => [z[0] + h.at(-1)[0] * (i + 1) * 0.03, z[1] + h.at(-1)[1] * (i + 1) * 0.03])];
    const reach = Math.hypot(b.w, b.h); for (let k = Math.ceil(reach / gap); k >= -Math.ceil(reach / gap); k--) out.push(offset(more, k * gap)); return out;
  }
  const c = Math.cos(rad(flow.angle ?? 0)), s = Math.sin(rad(flow.angle ?? 0)), half = Math.hypot(b.w, b.h) / 2 + gap, n = Math.ceil(half / gap);
  for (let k = n; k >= -n; k--) { const ox = b.cx - s * k * gap, oy = b.cy + c * k * gap, N = Math.ceil((2 * half) / 0.05); out.push(Array.from({ length: N + 1 }, (_, i) => { const t = -half + (2 * half * i) / N; return [ox + c * t, oy + s * t]; })); }
  return out;
}
const along = (line, t) => { const i = Math.min(line.length - 2, Math.floor(t)); return mixP(line[i], line[i + 1], t - i); };
/** A stretch of a line, with only as many points as its bend needs. */
function stretch(line, a, b) {
  const p = [along(line, a), along(line, b)], mid = along(line, (a + b) / 2), L = dist(p[0], p[1]), bow = dist(mid, mixP(p[0], p[1], 0.5));
  if (bow < 0.004 || L < 0.05) return p; const n = clamp(Math.ceil(L / 0.09) + 2, 4, 9); return Array.from({ length: n + 1 }, (_, i) => along(line, lerp(a, b, i / n)));
}

/**
 * Fills a shape. thread: one, or several from the outside in (or from first to last along `shades`).
 * max: the longest stitch before it is split; short: how short pieces of a painted area may be.
 */
export function fill(cloth, polys, { thread, flow = { angle: 0 }, max = 1.05, lift = 0.045, painted = false, shade, gap = cloth.gap, r = cloth.r, puff = 0, ragged = 0.006, kind, reverse = false, skip }) {
  const every = insideOf(polys), not = skip?.length ? insideOf(skip) : null, inside = Object.assign((x, y) => every(x, y) && !not?.(x, y), { box: every.box }), ch = cloth.chance, list = Array.isArray(thread) ? thread : [thread], all = lines(inside, flow, gap); let n = 0; if (reverse) all.reverse();
  const color = (p) => { if (list.length === 1) return list[0]; const v = clamp(shade ? shade(...p) + ch.of(-0.17, 0.17) : ch(), 0, 0.9999); return list[Math.floor(v * list.length)]; };
  for (const line of all) {
    const step = dist(line[0], line[1]) || 1e-9;
    for (const [a, b] of runsIn(line, inside)) {
      const L = (b - a) * step; if (L < gap * 0.8) continue; const u = a - ch.of(0, ragged) / step, v = b + ch.of(0, ragged) / step, cuts = [u]; n++;
      if (painted) { let at = u + ch.of(0.2, 0.62) / step; while (at < v - 0.16 / step) { cuts.push(at); at += ch.of(0.3, 0.62) / step; } }
      else if (L > max) { const k = Math.ceil(L / max), off = ([0, 2, 1, 3][n % 4] / 4 - 0.375) * 0.8; for (let i = 1; i < k; i++) cuts.push(a + ((b - a) * (i + off)) / k); }
      cuts.push(v); const back = n % 2 === 0;
      for (let i = 1; i < cuts.length; i++) { const k = back ? cuts.length - i : i, bite = k > 1 ? (painted ? ch.of(0.03, 0.09) : 0.05) / step : 0, p = stretch(line, Math.max(0, cuts[k - 1] - bite), Math.min(line.length - 1, cuts[k])); if (back) p.reverse(); cloth.stitch(color(along(line, clamp((cuts[k - 1] + cuts[k]) / 2, 0, line.length - 1))), p, { r, lift: painted ? lift * 0.6 : lift, puff, kind: kind ?? (painted ? "shade" : "satin") }); }
    }
  }
}

/** Satin across a stroke: rungs square to its middle line, from edge to edge. slant leans them; split parts them at the middle, as in a leaf. */
export function across(cloth, polys, guide, { thread, slant = 0, split = false, lift = 0.05, gap = cloth.gap, r = cloth.r, reach = 2, before = 0, after = 0, puff = 0, most = null, shades, skip }) {
  const inside = insideOf(polys), g = walk(guide, gap), h = headings(g), first = [], last = [], list = Array.isArray(thread) ? thread : [thread]; let made = 0;
  for (let k = Math.ceil(before / gap); k > 0; k--) first.push([[g[0][0] - h[0][0] * k * gap, g[0][1] - h[0][1] * k * gap], h[0]]); for (let k = 1; k <= Math.ceil(after / gap); k++) last.push([[g.at(-1)[0] + h.at(-1)[0] * k * gap, g.at(-1)[1] + h.at(-1)[1] * k * gap], h.at(-1)]);
  const rows = [...first, ...g.map((p, i) => [p, h[i]]), ...last], N = rows.length, s = rad(slant);
  const c = Math.cos(s), q = Math.sin(s), run = (p, [hx, hy], side, lim) => { const dx = -hy * side * c + hx * q, dy = hx * side * c + hy * q, n = Math.max(3, Math.ceil(lim / 0.03)), ray = Array.from({ length: n + 1 }, (_, j) => [p[0] + (dx * lim * j) / n, p[1] + (dy * lim * j) / n]), at = runsIn(ray, inside).find(([a, b]) => b - a > 0.2); return at && (at[0] === 0 || split) ? [along(ray, at[0]), along(ray, at[1])] : null; }; let was = null;
  rows.forEach(([p, h2], i) => {
    if (skip?.(p, i / N)) { was = null; return; } const lim = most ? most(i / N) : reach, ends = [1, -1].map((side) => run(p, h2, side, lim)), t = shades ? list[clamp(Math.floor(shades(i / N) * list.length), 0, list.length - 1)] : list[made % list.length], o = { r, lift, puff, kind: "satin" };
    if (!split && was) for (const k of [0, 1]) if (ends[k] && was.ends[k]) { // on the outside of a bend the rungs spread, and short stitches fill the gaps between them
      const D = dist(ends[k][1], was.ends[k][1]), parts = D < gap * 1.32 ? 1 : D < gap * 2.7 ? 2 : D < gap * 5.4 ? 4 : 8; if (D > gap * 9) continue; for (let j = 1; j < parts; j++) { const f = j / parts, deep = j % 2 ? parts / 2 : j % 4 ? parts / 4 : 1, u = mixP(was.h, h2, f), l = Math.hypot(...u) || 1, e = run(mixP(was.p, p, f), [u[0] / l, u[1] / l], k ? -1 : 1, lerp(was.lim, lim, f)); /* each goes in as far as there is a gap for it */ if (e && dist(...e) > gap * 1.6) cloth.stitch(t, [e[1], mixP(e[0], e[1], clamp((deep * gap * 1.1) / D, 0.12, 0.72))], { ...o, lift: lift * 0.8 }); } }
    was = { p, h: h2, ends, lim };
    if (split) { const flip = made % 2; for (const e of flip ? [ends[1], ends[0]] : ends) if (e && dist(...e) > gap * 0.7) cloth.stitch(t, e, o); made++; }
    else if (ends[0] && ends[1]) { const p2 = [ends[0][1], ends[1][1]]; if (made++ % 2) p2.reverse(); if (dist(...p2) > gap * 0.7) cloth.stitch(t, p2, o); } else if (ends[0] ?? ends[1]) { const e = ends[0] ?? ends[1]; if (dist(...e) > gap) { cloth.stitch(t, e, o); made++; } }
  });
}

// ---- lines

/** Stem stitch: each stitch leans over the one before, so a line looks like a cord. rows: side by side for a thick stem. */
export function stem(cloth, line, { thread, step = 0.085, rows = 1, taper = 0, r = cloth.r * 1.05, closed = false, lift = 0.018, over }) {
  const list = Array.isArray(thread) ? thread : [thread];
  for (let k = 0; k < rows; k++) { const full = offset(line, (t) => (k - (rows - 1) / 2) * r * 1.75 * (1 - taper * t), closed), p = walk(k % 2 ? full.reverse() : full, step, closed), h = headings(p, closed), w = r * 0.42, n = closed ? p.length : p.length - 1, P = (i) => p[closed ? i % p.length : Math.min(i, p.length - 1)], H = (i) => h[closed ? i % h.length : Math.min(i, h.length - 1)]; for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 2), u = H(i), v = H(i + 2); cloth.stitch(list[k % list.length], [[a[0] + u[1] * w, a[1] - u[0] * w], mixP(a, b, 0.5), [b[0] - v[1] * w, b[1] + v[0] * w]], { r, lift, over, thin: 0.35, kind: "stem" }); } }
}
export function split(cloth, line, { thread, step = 0.075, r = cloth.r * 0.95, closed = false }) { const p = walk(line, step, closed), n = closed ? p.length : p.length - 1, P = (i) => p[closed ? i % p.length : Math.min(i, p.length - 1)]; for (let i = 0; i < n; i++) cloth.stitch(thread, [P(i), mixP(P(i), P(i + 1), 0.7), mixP(P(i + 1), P(i + 2), 0.35)], { r, lift: 0.012, thin: 0.45, kind: "split" }); }
/** Back stitch: one straight stitch after another, shorter where the line bends. */
export function back(cloth, line, { thread, step = 0.1, r = cloth.r, closed = false, lift = 0.014 }) {
  const fine = walk(closed ? [...line, line[0]] : line, 0.012), h = headings(fine), cuts = [0]; let turned = 0;
  for (let i = 1; i < fine.length; i++) { turned += Math.abs(Math.atan2(h[i - 1][0] * h[i][1] - h[i - 1][1] * h[i][0], h[i - 1][0] * h[i][0] + h[i - 1][1] * h[i][1])); const L = (i - cuts.at(-1)) * 0.012; if ((L >= step || (turned > 0.55 && L > step * 0.42)) && (fine.length - i) * 0.012 > step * 0.4) { cuts.push(i); turned = 0; } }
  cuts.push(fine.length - 1); for (let i = 1; i < cuts.length; i++) { const a = fine[cuts[i - 1]], b = fine[cuts[i]], over = 0.004 / (dist(a, b) || 1); cloth.stitch(thread, [mixP(a, b, -over), mixP(a, b, 1 + over)], { r, lift, thin: 0.35, kind: "back" }); }
}
export function running(cloth, line, { thread, step = 0.12, space = 0.075, r = cloth.r * 1.1, closed = false }) { const n = Math.max(1, Math.round(lengthOf(line, closed) / (step + space))), p = walk(line, lengthOf(line, closed) / n / 10, closed), P = (i) => p[closed ? i % p.length : Math.min(i, p.length - 1)], k = Math.round((step / (step + space)) * 10); for (let i = 0; i < n; i++) cloth.stitch(thread, [P(i * 10 + 1), P(i * 10 + 1 + Math.round(k / 2)), P(i * 10 + 1 + k)], { r, lift: 0.022, kind: "running" }); }
/** Chain stitch: a row of loops, each held down by the next. */
export function chain(cloth, line, { thread, step = 0.115, wide = 0.42, r = Math.max(cloth.r * 0.95, step * 0.17), closed = false }) {
  const list = Array.isArray(thread) ? thread : [thread], p = walk(line, step / 4, closed), h = headings(p, closed), P = (i) => (closed ? (i + p.length) % p.length : clamp(i, 0, p.length - 1)), n = Math.floor((closed ? p.length : p.length - 1) / 4);
  for (let i = 0; i < n; i++) { const w = step * wide, S = [[-0.6, 0.1], [0.8, 0.75], [2.6, 1], [4.1, 0.62], [4.75, 0], [4.1, -0.62], [2.6, -1], [0.8, -0.75], [-0.6, -0.1]], pts = S.map(([s, o]) => { const f = i * 4 + s, k = P(Math.floor(f)), l = P(Math.floor(f) + 1), q = mixP(p[k], p[l], f - Math.floor(f)), d = h[k]; return [q[0] - d[1] * o * w, q[1] + d[0] * o * w]; }); cloth.stitch(list[i % list.length], pts, { r, up: [0.002, 0.012, 0.016, 0.018, 0.022, 0.018, 0.016, 0.012, 0.002], thin: 0, kind: "chain" }); }
}
/** Gold laid on the cloth in one length and held by small stitches across it. */
export function couch(cloth, line, { thread, tie, r = cloth.r * 1.15, every = 0.17, closed = false, ply = 2 }) {
  const step = 0.035, p = walk(line, step, closed), q = closed ? [...p, p[0]] : p, h = headings(q), base = q.map(([x, y]) => cloth.at(x, y));
  for (let k = 0; k < ply; k++) { const pts = q.map(([x, y], i) => { const a = (i * step * TAU) / (r * 13) + (k * TAU) / ply, s = Math.cos(a) * r * 0.62, e = i === 0 || i === q.length - 1 ? -0.02 : 0; return [x - h[i][1] * s, y + h[i][0] * s, Math.max(base[i], base[Math.max(0, i - 1)] ?? 0) * 0.95 + r * 1.15 + Math.sin(a) * r * 0.62 + e]; }); for (const [x, y, z] of pts) cloth.mark(x, y, z + r * 0.6, r); cloth.sewn.push({ thread, pts, r, thin: 0.15, kind: "couch", len: q.length * step, with: k }); }
  if (tie) { const n = Math.floor(((q.length - 1) * step) / every); for (let i = 0; i < n; i++) { const j = Math.min(q.length - 1, Math.round(((i + 0.5) * every) / step)), [x, y] = q[j], [hx, hy] = h[j], w = r * 2.1; cloth.sewn.push({ thread: tie, r: cloth.r * 0.62, thin: 0.2, kind: "tie", len: w * 2, pts: [-1, -0.75, 0, 0.75, 1].map((s, m) => [x - hy * w * s * 0.8 + hx * w * 0.12 * s, y + hx * w * s * 0.8 + hy * w * 0.12 * s, base[j] + [-0.01, r * 1.6, r * 2.75, r * 1.6, -0.01][m]]) }); } }
}

// ---- dots and loops

/** A French knot: the thread wound twice round the needle and pulled down through its own middle. */
export function knot(cloth, [x, y], { thread, size = 0.04, rise = 0, turns = 2.1 }) {
  const ch = cloth.chance, r = size * 0.36, R = size - r, a0 = ch() * TAU, n = Math.round(turns * 11), pts = [], up = [], t1 = ch.of(-0.22, 0.22), t2 = ch.of(-0.22, 0.22);
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + t * turns * TAU, k = R * lerp(1.02, 0.7, clamp(t * 1.5 - 0.5)), u = Math.cos(a) * k, v = Math.sin(a) * k; pts.push([x + u, y + v]); up.push(rise + r * 0.7 + r * 1.35 * t ** 1.2 + u * t1 + v * t2); }
  pts.push([x + (pts.at(-1)[0] - x) * 0.45, y + (pts.at(-1)[1] - y) * 0.45], [x, y]); up.push(rise + r * 1.7, rise + r * 0.6); return cloth.stitch(thread, pts, { r, up, thin: 0.1, kind: "knot" });
}
/** Points that keep their distance, as a patient hand sets them. */
export function scatter(inside, space, ch, loose = 0.16) { const b = inside.box, out = [], row = space * 0.866; let j = 0; for (let y = b.y0 + row / 2; y < b.y1; y += row, j++) for (let x = b.x0 + (j % 2 ? space / 2 : 0); x < b.x1 + space / 2; x += space) { const p = [x + ch.of(-loose, loose) * space, y + ch.of(-loose, loose) * space]; if (inside(...p)) out.push(p); } return out; }
/** Knots at an edge move up to their neighbors: chance leaves gaps there, and a knot across a gap looks dropped. */
function close(p, space) {
  for (let k = 0; k < 4; k++) for (const a of p) { const l = p.filter((b) => b !== a && Math.abs(b[0] - a[0]) < space * 1.6 && Math.abs(b[1] - a[1]) < space * 1.6).map((b) => ({ b, d: dist(a, b) })).sort((x, y) => x.d - y.d); if (l.length < 3 || l[1].d < space * 1.08) continue; const c = [0, 1].map((i) => (l[0].b[i] + l[1].b[i] + l[2].b[i]) / 3), D = dist(a, c) || 1; for (let step = Math.min(D, l[1].d - space * 0.98); step > space * 0.03; step *= 0.6) { const q = [0, 1].map((i) => a[i] + ((c[i] - a[i]) / D) * step); if (l.every(({ b }) => dist(q, b) > space * 0.84)) { a[0] = q[0]; a[1] = q[1]; break; } } }
  return p.length < 30 ? p : p.filter((a) => p.filter((b) => b !== a && dist(a, b) < space * 1.2).length > 1); // no room to move up: leave it out
}
export function knots(cloth, polys, { thread, size = 0.042, space = size * 1.62, puff = 0, sweep = 20, skip, brim = 0 }) {
  const all = insideOf(polys), not = skip?.length ? insideOf(skip) : null, inside = Object.assign((x, y) => all(x, y) && !not?.(x, y), { box: all.box }), ch = cloth.chance, list = Array.isArray(thread) ? thread : [thread], c = Math.cos(rad(sweep)), s = Math.sin(rad(sweep)); const near = (l) => (l.length < 30 ? l : l.filter((a) => l.filter((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < space * 1.5).length > 3)); /* a knot with hardly a neighbor looks lost */ let p = scatter(inside, space, ch); for (let k = 0; k < 6; k++) { const q = near(p); if (q.length === p.length) break; p = q; } p = close(p, space); p.sort((a, b) => a[0] * c + a[1] * s + ch.of(-0.09, 0.09) - (b[0] * c + b[1] * s));
  const high = typeof puff === "function" ? p.map((q) => puff(...q)) : null, top = high ? Math.max(1e-6, ...high) : 1; high?.forEach((h, i) => { high[i] = Math.max(h, top * brim); }); p.forEach((q, i) => knot(cloth, q, { thread: ch.pick(list), size: size * ch.of(0.88, 1.12) * (high ? lerp(0.74, 1.1, high[i] / top) : 1), rise: high ? high[i] : puff })); // smaller toward the edge, as fleece is
}
export function seed(cloth, polys, { thread, space = 0.15, long = 0.065, r = cloth.r * 0.9 }) { const ch = cloth.chance, list = Array.isArray(thread) ? thread : [thread]; for (const [x, y] of scatter(insideOf(polys), space, ch, 0.3)) { const a = ch() * TAU, c = Math.cos(a) * long * 0.5, s = Math.sin(a) * long * 0.5, t = ch.pick(list); for (const o of [-1, 1]) cloth.stitch(t, [[x - c - s * 0.42 * o, y - s + c * 0.42 * o], [x + c - s * 0.42 * o, y + s + c * 0.42 * o]], { r, lift: 0.016, kind: "seed" }); } }
/** Cross stitch: a row of half crosses, then back over them. */
export function cross(cloth, polys, { thread, cell = 0.1, r = cloth.r * 1.05, at }) {
  const inside = insideOf(polys), b = inside.box, x0 = Math.floor(b.x0 / cell), x1 = Math.ceil(b.x1 / cell), list = Array.isArray(thread) ? thread : [thread];
  for (let j = Math.ceil(b.y1 / cell); j >= Math.floor(b.y0 / cell); j--) { const row = []; for (let i = x0; i <= x1; i++) if (inside((i + 0.5) * cell, (j + 0.5) * cell)) row.push(i); const e = cell * 0.05, T = (i) => (at ? at(i, j) : list[0]); for (const i of row) cloth.stitch(T(i), [[i * cell + e, j * cell + e], [(i + 1) * cell - e, (j + 1) * cell - e]], { r, lift: 0.016, kind: "cross" }); for (const i of row.reverse()) { const p = [[(i + 1) * cell - e, j * cell + e], [i * cell + e, (j + 1) * cell - e]]; const st = cloth.stitch(T(i), p, { r, lift: 0.034, kind: "cross" }); if (st) st.pts.forEach((q, k) => { if (k && k < st.pts.length - 1) q[2] += r * 0.9; }); } }
}
/** Single loops held at the tip, like the petals of a daisy: [[from, to], …]. */
export function loops(cloth, list, { thread, wide = 0.24, r = cloth.r }) { const t = Array.isArray(thread) ? thread : [thread]; list.forEach(([a, b], i) => { const L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], w = L * wide, at = (s, o) => [a[0] + d[0] * L * s - d[1] * w * o, a[1] + d[1] * L * s + d[0] * w * o]; cloth.stitch(t[i % t.length], [at(0, 0.06), at(0.25, 0.55), at(0.55, 0.98), at(0.82, 0.8), at(0.97, 0.3), at(0.97, -0.3), at(0.82, -0.8), at(0.55, -0.98), at(0.25, -0.55), at(0, -0.06)], { r, up: [0, 0.016, 0.022, 0.022, 0.02, 0.02, 0.022, 0.022, 0.016, 0], thin: 0, kind: "loop" }); cloth.stitch(t[i % t.length], [at(0.9, 0), at(1.08, 0)], { r: r * 0.9, lift: 0.03, kind: "tie" }); }); }
/** A rose woven round five spokes. */
export function rose(cloth, [x, y], R, { thread, spokes = 5, r = cloth.r * 1.15 }) {
  const list = Array.isArray(thread) ? thread : [thread], ch = cloth.chance, a0 = ch() * TAU; for (let k = 0; k < spokes; k++) { const a = a0 + (k / spokes) * TAU; cloth.stitch(list.at(-1), [[x, y], [x + Math.cos(a) * R * 0.96, y + Math.sin(a) * R * 0.96]], { r: r * 0.8, lift: 0.008, kind: "straight" }); }
  const turns = Math.max(3, Math.round(R / (r * 1.45))), n = 22, parts = list.length; for (let k = 0; k < turns; k++) { const pts = [], up = []; for (let i = 0; i <= n; i++) { const t = k + i / n, a = a0 + t * TAU, q = 0.018 + (R - 0.018) * ((t + 0.15) / (turns + 0.15)); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); up.push(0.026 + 0.022 * Math.cos((t * TAU * spokes) / 2) + 0.05 * (1 - t / turns)); } cloth.stitch(list[Math.min(parts - 1, Math.floor((k / turns) * parts))], pts, { r, up, thin: 0, kind: "rose" }); }
}
/** Stitches square to an edge, wrapped over it: the thick border of a patch. */
export function blanket(cloth, line, { thread, wide = 0.14, gap = cloth.gap * 0.92, r = cloth.r * 1.1, closed = true, slant = 0.25, lift = 0.07 }) { const p = walk(line, gap, closed), h = headings(p, closed), t = Array.isArray(thread) ? thread : [thread]; p.forEach((q, i) => { const [x, y] = h[i], w = wide / 2; cloth.stitch(t[i % t.length], [[q[0] - y * w + x * w * slant, q[1] + x * w + y * w * slant], [q[0] + y * w - x * w * slant, q[1] - x * w - y * w * slant]], { r, lift, kind: "blanket" }); }); }
/** A flat spiral of gold cord from the edge to the middle. */
export function coil(cloth, [x, y], R, { thread, tie, r = cloth.r * 1.15 }) { const lead = r * 2.35, turns = (R - r) / lead, n = Math.ceil(turns * 40), p = Array.from({ length: n + 1 }, (_, i) => { const t = (i / n) * turns, a = -t * TAU + 0.6, q = R - r - lead * t; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }); couch(cloth, p, { thread, tie, r, every: 0.21 }); }
