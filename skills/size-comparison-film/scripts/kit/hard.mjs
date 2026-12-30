// What a workshop makes with saw and lathe: boards with any outline, turned posts, bars and lattices. Edges are eased,
// because an edge that catches the light is what makes a thing look made.
//
//   sawn   { outline: [[x,z] | [x,z,radius], …], holes: [outline, …], thick, at: [x,y,z], face: "front"|"side"|"top", turn, round }
//   turned { profile: [[radius,z] | [radius,z,rounding], …], at: [x,y,z], lean: [x,y,z], sides, round }   from the foot up
//   bars   [[from, to, width], …]        frame { … }  an iron tower
// Outlines may also be { round: [w,h,r] }, { ring: r }, { rect: [w,h] } round their own middle.
import { copies, rot, turned as spin } from "./soft.mjs";
const { cos, sin, PI, hypot, max, min, abs, acos, tan } = Math;

export class Mesh {
  constructor() { this.v = []; this.f = []; }
  point(p) { this.v.push(p[0], p[1], p[2]); return this.v.length / 3 - 1; }
  tri(a, b, c) { this.f.push(a, b, c); }
  quad(a, b, c, d) { this.f.push(a, b, c, a, c, d); }
  move(fn, from = 0) { for (let i = from * 3; i < this.v.length; i += 3) { const p = fn([this.v[i], this.v[i + 1], this.v[i + 2]]); this.v[i] = p[0]; this.v[i + 1] = p[1]; this.v[i + 2] = p[2]; } }
  get done() { return { verts: new Float32Array(this.v), faces: new Uint32Array(this.f), sides: 3, smooth: true }; }
}

/** Corners with a radius become arcs. Closed lines by default. */
export function eased(points, round = 0, closed = true, step = 0.26) {
  const n = points.length, out = [];
  points.forEach((p, i) => {
    const want = p[2] ?? round; if (!want || (!closed && (i === 0 || i === n - 1))) return out.push([p[0], p[1]]);
    const a = points[(i + n - 1) % n], b = points[(i + 1) % n], u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = hypot(...u), lv = hypot(...v); if (lu < 1e-9 || lv < 1e-9) return;
    const c = max(-1, min(1, (u[0] * v[0] + u[1] * v[1]) / lu / lv)), half = acos(c) / 2; if (half > 1.5) return out.push([p[0], p[1]]);
    const t = min(want / tan(half), lu * 0.499, lv * 0.499), r = t * tan(half), s = [p[0] + (u[0] / lu) * t, p[1] + (u[1] / lu) * t], e = [p[0] + (v[0] / lv) * t, p[1] + (v[1] / lv) * t], mx = u[0] / lu + v[0] / lv, my = u[1] / lu + v[1] / lv, ml = hypot(mx, my), o = [p[0] + ((mx / ml) * r) / sin(half), p[1] + ((my / ml) * r) / sin(half)];
    let a0 = Math.atan2(s[1] - o[1], s[0] - o[0]), a1 = Math.atan2(e[1] - o[1], e[0] - o[0]); while (a1 - a0 > PI) a1 -= 2 * PI; while (a1 - a0 < -PI) a1 += 2 * PI;
    const m = max(2, Math.ceil(abs(a1 - a0) / step)); for (let k = 0; k <= m; k++) { const q = a0 + ((a1 - a0) * k) / m; out.push([o[0] + r * cos(q), o[1] + r * sin(q)]); }
  });
  return out;
}
export const area = (p) => p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const plain = (o) => {
  if (Array.isArray(o)) return o;
  const [x, y] = o.at ?? [0, 0];
  if (o.ring) return Array.from({ length: o.sides ?? 48 }, (_, k) => [x + o.ring * cos((k * 2 * PI) / (o.sides ?? 48)), y + (o.high ?? o.ring) * sin((k * 2 * PI) / (o.sides ?? 48))]);
  const [w, h, r = 0] = o.round ?? o.rect; return [[x - w / 2, y - h / 2, r], [x + w / 2, y - h / 2, r], [x + w / 2, y + h / 2, r], [x - w / 2, y + h / 2, r]];
};

/** Triangles of an outline with holes, by cutting ears. Every ring is a list of [x, y]; returns indices into all rings put end to end. */
export function ears(outer, holes = [], near = 0) { // near: how far outside a triangle a point still counts as in it
  const pts = [...outer, ...holes.flat()], X = (i) => pts[i][0], Y = (i) => pts[i][1];
  let ring = outer.map((_, i) => i); if (area(outer) < 0) ring.reverse();
  let at = outer.length; const rest = holes.map((h) => { const r = h.map((_, i) => at + i); at += h.length; if (area(h) > 0) r.reverse(); return r; });
  rest.sort((a, b) => max(...b.map(X)) - max(...a.map(X)));
  const turn = (a, b, c) => (X(b) - X(a)) * (Y(c) - Y(a)) - (Y(b) - Y(a)) * (X(c) - X(a)), same = (a, b) => X(a) === X(b) && Y(a) === Y(b);
  const sees = (i, q, own) => { // is q inside the corner at ring[i], with no line in between?
    const n = ring.length, a = ring[(i + n - 1) % n], b = ring[i], c = ring[(i + 1) % n], open = turn(a, b, c) > 0 ? turn(a, b, q) > 0 && turn(b, c, q) > 0 : turn(a, b, q) > 0 || turn(b, c, q) > 0; if (!open) return false;
    for (const r of [ring, own, ...rest.slice(rest.indexOf(own) + 1)]) for (let k = 0; k < r.length; k++) {
      const u = r[k], v = r[(k + 1) % r.length], onto = turn(b, q, u); if (!same(u, b) && !same(u, q) && abs(onto) < 1e-15 && (X(u) - X(b)) * (X(u) - X(q)) + (Y(u) - Y(b)) * (Y(u) - Y(q)) < 0) return false;
      if (same(u, b) || same(u, q) || same(v, b) || same(v, q)) continue; if (onto * turn(b, q, v) < 0 && turn(u, v, b) * turn(u, v, q) < 0) return false;
    }
    return true;
  };
  for (const h of rest) { // a cut from the hole's rightmost point to the line around it
    let m = 0; h.forEach((q, i) => { if (X(q) > X(h[m])) m = i; }); const px = X(h[m]), py = Y(h[m]); let best = Infinity, to = -1;
    for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], ya = Y(a), yb = Y(b); if ((ya <= py && yb >= py) && ya !== yb) { const x = X(a) + ((py - ya) / (yb - ya)) * (X(b) - X(a)); if (x >= px - 1e-12 && x - px < best) { best = x - px; to = X(a) > X(b) ? i : (i + 1) % ring.length; } } }
    if (to < 0) { let d = Infinity; ring.forEach((q, i) => { const w = hypot(X(q) - px, Y(q) - py); if (w < d) { d = w; to = i; } }); }
    else { const hit = [px + best, py], v = ring[to]; let ang = Infinity, pick = to; ring.forEach((q, i) => { if (q === v || X(q) < px) return; if (inside(X(q), Y(q), [px, py], hit, [X(v), Y(v)])) { const w = abs(Y(q) - py) / (X(q) - px + 1e-12); if (w < ang) { ang = w; pick = i; } } }); to = pick; }
    if (!sees(to, h[m], h)) { let d = Infinity; ring.forEach((q, i) => { const w = hypot(X(q) - px, Y(q) - py); if (w < d && sees(i, h[m], h)) { d = w; to = i; } }); } // where an earlier cut ends the line has the same point twice, and only one of the two looks at this hole
    ring = [...ring.slice(0, to + 1), ...h.slice(m), ...h.slice(0, m + 1), ...ring.slice(to)];
  }
  const out = []; let i = 0, miss = 0;
  while (ring.length > 3 && miss <= ring.length) {
    const n = ring.length, a = ring[(i + n - 1) % n], b = ring[i % n], c = ring[(i + 1) % n], A = [X(a), Y(a)], B = [X(b), Y(b)], C = [X(c), Y(c)], w = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
    let ear = w > 1e-16; if (ear) for (const q of ring) { if (q === a || q === b || q === c) continue; const x = X(q), y = Y(q); if ((x === A[0] && y === A[1]) || (x === B[0] && y === B[1]) || (x === C[0] && y === C[1])) continue; if (inside(x, y, A, B, C, near)) { ear = false; break; } }
    if (ear || abs(w) <= 1e-16) { if (ear) out.push(a, b, c); ring.splice(i % n, 1); miss = 0; i = (i + n - 1) % n; if (i >= ring.length) i = 0; } else { i = (i + 1) % n; miss++; }
  }
  if (ring.length === 3) out.push(...ring);
  return out;
}
const inside = (x, y, a, b, c, near = 0) => { const s = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), u = s(a, b), v = s(b, c), w = s(c, a); return (u >= -near && v >= -near && w >= -near) || (u <= near && v <= near && w <= near); };

/** The ring moved inward by d (outward for holes that run the other way); less where `ease`, a share per point, says so. */
export function inset(ring, d, ease) {
  const n = ring.length, s = area(ring) > 0 ? 1 : -1;
  return ring.map((p, i) => {
    const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], u = unit(p[0] - a[0], p[1] - a[1]), v = unit(b[0] - p[0], b[1] - p[1]), n1 = [-u[1] * s, u[0] * s], n2 = [-v[1] * s, v[0] * s], m = unit(n1[0] + n2[0], n1[1] + n2[1]), k = min(2.2, 1 / max(m[0] * n1[0] + m[1] * n1[1], 0.2));
    const by = ease ? d * ease[i] : d; return [p[0] + m[0] * by * k, p[1] + m[1] * by * k];
  });
}
const unit = (x, y) => { const l = hypot(x, y) || 1; return [x / l, y / l]; };
const tidy = (ring, e = 1e-7) => { const out = []; for (const p of ring) if (!out.length || hypot(p[0] - out.at(-1)[0], p[1] - out.at(-1)[1]) > e) out.push(p); while (out.length > 3 && hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) <= e) out.pop(); return out; };
/** Corners rounder than their radius allows turn inside out when they are moved in: such points are left out. */
const clean = (moved, was) => {
  const xs = was.map((p) => p[0]), ys = was.map((p) => p[1]), e = max(max(...xs) - min(...xs), max(...ys) - min(...ys)) * 1e-5; let k = moved.map((_, i) => i);
  for (let gone = true; gone && k.length > 3; ) { gone = false; for (let i = 0; i < k.length && k.length > 3; i++) { const a = k[i], b = k[(i + 1) % k.length], m = [moved[b][0] - moved[a][0], moved[b][1] - moved[a][1]], w = [was[b][0] - was[a][0], was[b][1] - was[a][1]]; if (hypot(...m) <= e || m[0] * w[0] + m[1] * w[1] < 0) { k.splice((i + 1) % k.length, 1); gone = true; i--; } } }
  return k.map((i) => moved[i]);
};

/** Where closed lines cross each other or themselves: the ends of the edges that do, as [ring, point]. */
export function knots(rings) {
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), out = [];
  const edges = rings.flatMap((q, ring) => q.map((a, i) => { const j = (i + 1) % q.length, b = q[j]; return { a, b, ring, i, j, x0: min(a[0], b[0]), x1: max(a[0], b[0]), y0: min(a[1], b[1]), y1: max(a[1], b[1]) }; })).sort((p, q) => p.x0 - q.x0);
  for (let u = 0; u < edges.length; u++) for (let v = u + 1; v < edges.length && edges[v].x0 <= edges[u].x1; v++) { const e = edges[u], f = edges[v]; if (e.y0 > f.y1 || f.y0 > e.y1 || (e.ring === f.ring && (e.i === f.j || f.i === e.j))) continue; if (side(e.a, e.b, f.a) * side(e.a, e.b, f.b) < 0 && side(f.a, f.b, e.a) * side(f.a, f.b, e.b) < 0) out.push([e.ring, e.i], [e.ring, e.j], [f.ring, f.i], [f.ring, f.j]); }
  return out;
}
/** Whether triangles t of the points `all` leave a hole in what lies between a line and its holes, cover a spot twice or reach beside it, or beside the shape they belong to: looked at point by point. */
function torn({ O, H, all, t }, outer, inner) {
  const xs = O.map((p) => p[0]), ys = O.map((p) => p[1]), x0 = min(...xs), y0 = min(...ys), w = max(...xs) - x0, h = max(...ys) - y0, N = 48, T = []; for (let i = 0; i < t.length; i += 3) T.push([all[t[i]], all[t[i + 1]], all[t[i + 2]]]);
  const round = (q, x, y) => { let n = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; if (a[1] <= y !== b[1] <= y && a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]) > x) n += b[1] > a[1] ? 1 : -1; } return n !== 0; }; let bad = 0, whole = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = x0 + ((i + 0.3791) / N) * w, y = y0 + ((j + 0.4137) / N) * h, should = round(O, x, y) && !H.some((q) => round(q, x, y)) ? 1 : 0; whole += should; const n = T.reduce((n, [a, b, c]) => n + (inside(x, y, a, b, c) ? 1 : 0), 0); if (n !== should || (n && (!round(outer, x, y) || inner.some((q) => round(q, x, y))))) bad++; }
  return bad > whole * 0.006;
}
/** A flat outline with a thickness and eased edges, lying in x-z with its front at y = 0 and its back at y = thick. */
export function board(mesh, outline, holes, thick, round = 0.004, back = true) {
  let outer = tidy(eased(plain(outline))); if (area(outer) < 0) outer.reverse();
  const inner = holes.map((h) => { const q = tidy(eased(plain(h))); if (area(q) < 0) q.reverse(); return q; }), r = min(round, thick * 0.45), N = r > 0 ? 3 : 0, first = mesh.v.length / 3;
  const rows = Array.from({ length: N + 1 }, (_, k) => { const a = (k / (N || 1)) * PI / 2; return r > 0 ? [r * (1 - sin(a)), r * (1 - cos(a))] : [0, 0]; }); // [inward, back], from the front face to the side
  const size = (o, h) => Math.abs(area(o)) - h.reduce((q, r) => q + Math.abs(area(r)), 0), want = size(outer, inner); let ease = null;
  const moved = (e, tidied) => { const o = inset(outer, e, ease?.[0]), h = inner.map((q, i) => inset(q, -e, ease?.[i + 1])); return tidied ? [clean(o, outer), h.map((q, i) => clean(q, inner[i]))] : [o, h]; };
  const front = (ways) => { let best = null; for (const [e, tidied, turned] of ways) { // turned: points that lay level no longer do, and one on a triangle's edge counts as in it
    const [O, H] = moved(e, tidied), all = [...O, ...H.flat()], spun = (q) => (turned ? q.map(([x, y]) => [x * cos(turned) - y * sin(turned), x * sin(turned) + y * cos(turned)]) : q), t = ears(spun(O), H.map(spun), turned ? want * 1e-9 : 0); let got = 0; for (let i = 0; i < t.length; i += 3) { const [p, q, r] = [all[t[i]], all[t[i + 1]], all[t[i + 2]]]; got += Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1])) / 2; }
    const off = Math.abs(got - size(O, H)) / want + Math.max(0, Math.abs(size(O, H) / want - 1) - (ease ? 0.6 : 0.35)) + (ease ? Math.max(0, size(O, H) / want - 1) + (knots([O, ...H]).length || torn({ O, H, all, t }, outer, inner) ? 0.5 : 0) : 0); if (!best || off < best.off - 0.004) best = { off, O, H, all, t }; if (off < 0.004) break;
  } return best; };
  const caps = (d, y, flip) => { // moved in, a narrow notch can turn inside out; then the next way of closing the front is tried
    const plain = () => front([[d, true], [d, false], [d * 0.5, true], [d * 0.5, false], [0, false]]); let best = ease ? null : plain();
    if (!best || best.off > 0.004 || (knots([best.O, ...best.H]).length && torn(best, outer, inner))) { // a stroke thinner than its two edges: they are eased less there, until they don't run into each other
      if (!ease) { ease = [outer, ...inner].map((q) => q.map(() => 1)); for (let go = 0; go < 40; go++) { const [O, H] = moved(d, false), bad = new Set(knots([O, ...H]).map(([a, b]) => `${a},${b}`)); if (!bad.size) break; for (const at of bad) { const [a, b] = at.split(","); ease[a][b] = go > 24 || ease[a][b] < 0.06 ? 0 : ease[a][b] * 0.6; } } }
      best = front([[d, false], [d, false, 0.7], [d * 0.5, false], [d * 0.5, false, 0.7], [0, false], [0, false, 0.7]]);
    }
    const ids = best.all.map(([x, z]) => mesh.point([x, y, z])), { t } = best; for (let i = 0; i < t.length; i += 3) flip ? mesh.tri(ids[t[i]], ids[t[i + 2]], ids[t[i + 1]]) : mesh.tri(ids[t[i]], ids[t[i + 1]], ids[t[i + 2]]);
  };
  caps(rows[0][0], 0, false); if (back) caps(rows[0][0], thick, true);
  const side = (ring, out, k) => {
    const n = ring.length, lines = [...rows, ...(back ? rows.map(([d, y]) => [d, thick - y]).reverse() : [[0, thick]])], sharp = ring.map((p, i) => { const a = ring[(i + n - 1) % n], b = ring[(i + 1) % n], u = unit(p[0] - a[0], p[1] - a[1]), v = unit(b[0] - p[0], b[1] - p[1]); return u[0] * v[0] + u[1] * v[1] < 0.86; });
    const ids = lines.map(([d, y]) => { const q = inset(ring, out ? d : -d, ease?.[k]), a = q.map(([x, z]) => mesh.point([x, y, z])), b = q.map(([x, z], i) => (sharp[i] ? mesh.point([x, y, z]) : a[i])); return [a, b]; });
    for (let k = 0; k < lines.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = ids[k][1][i], b = ids[k][0][j], c = ids[k + 1][0][j], d = ids[k + 1][1][i]; out ? mesh.quad(a, d, c, b) : mesh.quad(a, b, c, d); }
  };
  side(outer, true, 0); inner.forEach((h, i) => side(h, false, i + 1));
  return first;
}
const FACES = { front: null, side: [0, 0, 90], top: [-90, 0, 0], left: [0, 0, -90], back: [0, 0, 180] };
/** Brings what was made at the origin to its place. */
function put(mesh, from, s) {
  const m = rot(s.turn ?? [0, 0, 0]), f = FACES[s.face ?? "front"], g = f ? rot(f) : null, [x, y, z] = s.at ?? [0, 0, 0];
  mesh.move((p) => { let q = g ? spin(g, p) : p; q = s.turn ? spin(m, q) : q; return [q[0] + x, q[1] + y, q[2] + z]; }, from);
}
/** Copies of whatever was added since `from`: mirrors turn their faces round. */
function repeat(mesh, from, faceFrom, s) {
  const list = copies(s).slice(0), verts = mesh.v.slice(from * 3), faces = mesh.f.slice(faceFrom); if (list.length < 2) return;
  mesh.v.length = from * 3; mesh.f.length = faceFrom;
  for (const [m, [ax, ay]] of list) { const base = mesh.v.length / 3, flip = m[0] * (m[4] * m[8] - m[5] * m[7]) - m[1] * (m[3] * m[8] - m[5] * m[6]) + m[2] * (m[3] * m[7] - m[4] * m[6]) < 0; for (let i = 0; i < verts.length; i += 3) { const q = spin(m, [verts[i] - ax, verts[i + 1] - ay, verts[i + 2]]); mesh.v.push(q[0] + ax, q[1] + ay, q[2]); } for (let i = 0; i < faces.length; i += 3) { const [a, b, c] = [faces[i], faces[i + 1], faces[i + 2]].map((q) => q - from + base); flip ? mesh.f.push(a, c, b) : mesh.f.push(a, b, c); } }
}

export function sawn(list) {
  const mesh = new Mesh();
  for (const s of list) { const v = mesh.v.length / 3, f = mesh.f.length; board(mesh, s.outline, s.holes ?? [], s.thick, s.round ?? 0.004, s.back !== false); put(mesh, v, s); repeat(mesh, v, f, s); }
  return mesh.done;
}

/** Posts, wheels, bottles, noses: a profile that goes round. */
export function lathe(list) {
  const mesh = new Mesh();
  for (const s of list) {
    const v0 = mesh.v.length / 3, f0 = mesh.f.length, n = s.sides ?? 72, soft = eased(s.profile, s.round ?? 0.004, false, 0.32), line = [];
    soft.forEach((p, i) => { // a flat stretch gets a loop close to each end, so that its shading stays flat
      line.push(p); const q = soft[i + 1]; if (!q) return; const L = hypot(q[0] - p[0], q[1] - p[1]), e = min((s.round ?? 0.004) * 0.6, L * 0.2); if (L > (s.round ?? 0.004) * 3) line.push([p[0] + ((q[0] - p[0]) * e) / L, p[1] + ((q[1] - p[1]) * e) / L], [q[0] - ((q[0] - p[0]) * e) / L, q[1] - ((q[1] - p[1]) * e) / L]);
    });
    const ribs = s.ribs ? (k) => 1 + s.ribs[1] * cos((k * 2 * PI * s.ribs[0]) / n) : () => 1;
    const [a0, a1] = (s.arc ?? [0, 360]).map((v) => (v * PI) / 180), open = !!s.arc, way = (k) => a0 + ((a1 - a0) * k) / (open ? n - 1 : n); // arc: only this part of the way round, from the right by the back to the left
    const rings = line.map(([r, z]) => (r < 1e-7 ? [mesh.point([0, 0, z])] : Array.from({ length: n }, (_, k) => mesh.point([r * ribs(k) * cos(way(k)), r * ribs(k) * sin(way(k)), z]))));
    for (let i = 0; i < rings.length - 1; i++) { const a = rings[i], b = rings[i + 1]; for (let k = 0; k < (open ? n - 1 : n); k++) { const j = (k + 1) % n; if (a.length === 1 && b.length === 1) continue; if (a.length === 1) mesh.tri(a[0], b[j], b[k]); else if (b.length === 1) mesh.tri(a[k], a[j], b[0]); else mesh.quad(a[k], a[j], b[j], b[k]); } }
    const cap = (ring, up) => { if (ring.length === 1) return; const z = mesh.v[ring[0] * 3 + 2], c = mesh.point([0, 0, z]), own = ring.map((i) => mesh.point([mesh.v[i * 3], mesh.v[i * 3 + 1], z])); for (let k = 0; k < n; k++) up ? mesh.tri(c, own[k], own[(k + 1) % n]) : mesh.tri(c, own[(k + 1) % n], own[k]); };
    const [p0, p1] = [s.profile[0], s.profile.at(-1)]; if (!open && hypot(p0[0] - p1[0], p0[1] - p1[1]) > 1e-6) { cap(rings[0], false); cap(rings.at(-1), true); } // a profile that closes on itself is a ring: it has a hole
    put(mesh, v0, { at: s.at, turn: s.lean }); repeat(mesh, v0, f0, s);
  }
  return mesh.done;
}

/** Square bars: [[from, to, width], …]. Flat faces with hard edges. */
export function beams(lines) {
  const mesh = new Mesh(), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (a) => { const l = hypot(...a) || 1; return a.map((v) => v / l); };
  for (const [a, b, w0, w1 = w0] of lines) {
    const d = norm(b.map((v, i) => v - a[i])), u = norm(cross(d, abs(d[2]) > 0.95 ? [1, 0, 0] : [0, 0, 1])), t = cross(d, u), P = [[a, -1], [b, 1]].map(([p, s]) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([su, st]) => p.map((v, i) => v + (s * d[i] * w0 * 0.5) + (su * u[i] * w0 + st * t[i] * w1) * 0.5)));
    const face = (...q) => mesh.quad(...q.map((p) => mesh.point(p)));
    face(P[0][3], P[0][2], P[0][1], P[0][0]); face(...P[1]); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; face(P[0][k], P[0][j], P[1][j], P[1][k]); }
  }
  return { ...mesh.done, smooth: false };
}

/** A tower of iron: legs of four bars each, crossed on every side. levels: [z, outer half width, inner half width or 0 where the legs have met, panels up to the next level]. */
export function frame(spec) {
  const L = spec.levels, bar = spec.bar, thin = spec.cross ?? bar * 0.6, out = [];
  for (let l = 0; l < L.length - 1; l++) {
    const [z0, o0, i0, n] = L[l], [z1, o1, i1] = L[l + 1]; if (!n) continue;
    const at = (z, a, b) => a + ((b - a) * (z - z0)) / (z1 - z0), zs = Array.from({ length: n + 1 }, (_, k) => z0 + ((z1 - z0) * k) / n);
    for (let k = 0; k < n; k++) {
      const za = zs[k], zb = zs[k + 1], oa = at(za, o0, o1), ob = at(zb, o0, o1), ia = at(za, i0, i1), ib = at(zb, i0, i1), four = ia > 1e-6 || ib > 1e-6;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
        const ca = [[oa, oa], [ia, oa], [ia, ia], [oa, ia]].map(([x, y]) => [sx * x, sy * y, za]), cb = [[ob, ob], [ib, ob], [ib, ib], [ob, ib]].map(([x, y]) => [sx * x, sy * y, zb]);
        for (const q of four ? [0, 1, 2, 3] : [0]) out.push([ca[q], cb[q], bar]);
        if (four) for (let q = 0; q < 4; q++) { const j = (q + 1) % 4; out.push([ca[q], cb[j], thin], [ca[j], cb[q], thin], [cb[q], cb[j], thin]); }
      }
      if (!four) { const ring = (o, z) => [[-o, -o, z], [o, -o, z], [o, o, z], [-o, o, z]], ra = ring(oa, za), rb = ring(ob, zb); for (let q = 0; q < 4; q++) { const j = (q + 1) % 4; out.push([ra[q], rb[j], thin], [ra[j], rb[q], thin], [rb[q], rb[j], thin]); } }
    }
  }
  for (const [z0, half, z1, y0, deep] of spec.arches ?? []) for (let side = 0; side < 4; side++) {
    const R = rot([0, 0, 90 * side]), arc = (h, d) => Array.from({ length: 25 }, (_, k) => { const t = (PI * k) / 24; return [h * cos(t), 0, z0 + (z1 - z0 + d) * sin(t)]; }), lean = (p) => spin(R, [p[0], -(y0 - (spec.lean ?? 0) * (p[2] - z0)), p[2]]), P = arc(half, 0).map(lean), Q = arc(half + deep, deep).map(lean);
    for (let k = 0; k < 24; k++) out.push([P[k], P[k + 1], bar], [Q[k], Q[k + 1], bar], [P[k], Q[k + 1], thin], [Q[k], P[k + 1], thin]);
  }
  return beams(out);
}
