// Lines and shapes on a flat sheet: SVG paths to points, what is inside, distances to the edge, the middle line of a stroke.
export const TAU = Math.PI * 2, rad = (d) => (d * Math.PI) / 180;
export const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const mixP = (p, q, k) => [lerp(p[0], q[0], k), lerp(p[1], q[1], k)], dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** Chance that comes out the same every time. */
export function rng(seed = 1) {
  let a = typeof seed === "number" ? seed >>> 0 : [...String(seed)].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
  const next = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  next.of = (lo, hi) => lo + (hi - lo) * next(); next.pick = (list) => list[Math.floor(next() * list.length)];
  return next;
}

const NUM = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
/** An SVG path as lines of points: [{ pts, closed }]. */
export function parsePath(d, step = 1.2) {
  const out = []; let cur = null, x = 0, y = 0, sx = 0, sy = 0, px = 0, py = 0, was = "";
  const to = (a, b) => { cur.pts.push([a, b]); x = a; y = b; }, begin = () => { if (!cur) { cur = { pts: [[x, y]], closed: false }; out.push(cur); } };
  const cubic = (a, b, c, e, f, g) => { const n = Math.max(3, Math.ceil((Math.hypot(a - x, b - y) + Math.hypot(c - a, e - b) + Math.hypot(f - c, g - e)) / step)), x0 = x, y0 = y; for (let i = 1; i <= n; i++) { const t = i / n, u = 1 - t; to(u * u * u * x0 + 3 * u * u * t * a + 3 * u * t * t * c + t * t * t * f, u * u * u * y0 + 3 * u * u * t * b + 3 * u * t * t * e + t * t * t * g); } };
  const tokens = String(d).match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/g) ?? []; let i = 0, c = "";
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) c = tokens[i++]; else if (!c) throw new Error(`The path "${String(d).slice(0, 30)}" doesn't begin with M`);
    const C = c.toUpperCase(), n = NUM[C], rel = c !== C; if (n === undefined) throw new Error(`"${c}" is not a path command`);
    const v = tokens.slice(i, i + n).map(Number); if (v.length < n || v.some(Number.isNaN)) throw new Error(`The path "${String(d).slice(0, 40)}" stops in the middle of ${c}`); i += n;
    const X = (k) => v[k] + (rel ? x : 0), Y = (k) => v[k] + (rel ? y : 0);
    if (C === "M") { x = X(0); y = Y(1); sx = x; sy = y; cur = null; begin(); c = rel ? "l" : "L"; was = "M"; continue; }
    if (C === "Z") { if (cur) cur.closed = true; x = sx; y = sy; cur = null; was = "Z"; continue; }
    begin();
    if (C === "L") to(X(0), Y(1)); else if (C === "H") to(X(0), y); else if (C === "V") to(x, v[0] + (rel ? y : 0));
    else if (C === "C") { const q = [X(0), Y(1), X(2), Y(3), X(4), Y(5)]; cubic(...q); px = q[2]; py = q[3]; }
    else if (C === "S") { const a = /[CS]/.test(was) ? 2 * x - px : x, b = /[CS]/.test(was) ? 2 * y - py : y, q = [X(0), Y(1), X(2), Y(3)]; cubic(a, b, ...q); px = q[0]; py = q[1]; }
    else if (C === "Q" || C === "T") { let a, b, e, f; if (C === "Q") { a = X(0); b = Y(1); e = X(2); f = Y(3); } else { a = /[QT]/.test(was) ? 2 * x - px : x; b = /[QT]/.test(was) ? 2 * y - py : y; e = X(0); f = Y(1); } const x0 = x, y0 = y; cubic(x0 + (2 / 3) * (a - x0), y0 + (2 / 3) * (b - y0), e + (2 / 3) * (a - e), f + (2 / 3) * (b - f), e, f); px = a; py = b; }
    else if (C === "A") arc(v[0], v[1], v[2], v[3], v[4], X(5), Y(6));
    was = C;
  }
  function arc(rx, ry, rot, large, sweep, ex, ey) {
    rx = Math.abs(rx); ry = Math.abs(ry); if (!rx || !ry || (ex === x && ey === y)) return to(ex, ey);
    const f = rad(rot), cs = Math.cos(f), sn = Math.sin(f), dx = (x - ex) / 2, dy = (y - ey) / 2, a = cs * dx + sn * dy, b = -sn * dx + cs * dy, l = (a * a) / (rx * rx) + (b * b) / (ry * ry); if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
    const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * b * b - ry * ry * a * a) / (rx * rx * b * b + ry * ry * a * a))), cx = (k * rx * b) / ry, cy = (-k * ry * a) / rx, mx = cs * cx - sn * cy + (x + ex) / 2, my = sn * cx + cs * cy + (y + ey) / 2;
    const t0 = Math.atan2((b - cy) / ry, (a - cx) / rx); let dt = Math.atan2((-b - cy) / ry, (-a - cx) / rx) - t0; if (sweep && dt < 0) dt += TAU; if (!sweep && dt > 0) dt -= TAU;
    const n = Math.max(4, Math.ceil((Math.abs(dt) * Math.max(rx, ry)) / step)); for (let i = 1; i <= n; i++) { const t = t0 + (dt * i) / n; to(mx + cs * rx * Math.cos(t) - sn * ry * Math.sin(t), my + sn * rx * Math.cos(t) + cs * ry * Math.sin(t)); }
  }
  for (const s of out) { const q = s.pts; for (let k = q.length - 1; k > 0; k--) if (dist(q[k], q[k - 1]) < 1e-6) q.splice(k, 1); if (s.closed && q.length > 2 && dist(q[0], q.at(-1)) < 1e-6) q.pop(); }
  return out.filter((s) => s.pts.length > 1);
}

export const ellipse = (x, y, rx, ry = rx, rot = 0, n = 48) => Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, u = Math.cos(a) * rx, v = Math.sin(a) * ry, c = Math.cos(rot), s = Math.sin(rot); return [x + u * c - v * s, y + u * s + v * c]; });
/** A hoop's line: an oval with a little more room in its corners. */
export const oval = (a, b, n = 160, e = 2.5) => Array.from({ length: n }, (_, i) => { const t = (i / n) * TAU, c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.abs(c) ** (2 / e), b * Math.sign(s) * Math.abs(s) ** (2 / e)]; });
export const ovalAt = (x, y, a, b, e = 2.5) => (Math.abs(x / a) ** e + Math.abs(y / b) ** e) ** (1 / e);
export const lengthOf = (p, closed) => p.reduce((n, q, i) => n + (i ? dist(q, p[i - 1]) : 0), 0) + (closed ? dist(p.at(-1), p[0]) : 0);
/** Points at even steps along a line, with the way it runs there. */
export function walk(p, step, closed = false) {
  const q = closed ? [...p, p[0]] : p, L = lengthOf(q), n = Math.max(1, Math.round(L / step)), out = []; let i = 1, done = 0;
  for (let k = 0; k <= (closed ? n - 1 : n); k++) { const s = (L * k) / n; while (i < q.length - 1 && done + dist(q[i - 1], q[i]) < s) done += dist(q[i - 1], q[i++]); const l = dist(q[i - 1], q[i]) || 1e-9; out.push(mixP(q[i - 1], q[i], clamp((s - done) / l))); }
  return out;
}
export const headings = (p, closed = false) => p.map((_, i) => { const a = p[i - 1] ?? (closed ? p.at(-1) : p[i]), b = p[i + 1] ?? (closed ? p[0] : p[i]), l = dist(a, b) || 1e-9; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
export const offset = (p, d, closed = false) => { const h = headings(p, closed); return p.map((q, i) => [q[0] - h[i][1] * (typeof d === "function" ? d(i / (p.length - 1)) : d), q[1] + h[i][0] * (typeof d === "function" ? d(i / (p.length - 1)) : d)]); };
/** A smooth line through a few points. */
export function through(points, closed = false, n = 10) {
  const g = (i) => (closed ? points[(i + points.length) % points.length] : points[clamp(i, 0, points.length - 1)]), out = [], end = closed ? points.length : points.length - 1;
  for (let i = 0; i < end; i++) { const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, f = (j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t); out.push([f(0), f(1)]); } }
  if (!closed) out.push(points.at(-1)); return out;
}
export const box = (lists) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const l of lists) for (const [x, y] of l) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return { x0: a, y0: b, x1: c, y1: d, w: c - a, h: d - b, cx: (a + c) / 2, cy: (b + d) / 2 }; };
/** How far line B must hang below line A so that `gap` of cloth stays free between them wherever they pass each other, both given as outlines around the same height; -Infinity when they never do. */
export function apart(A, B, gap, per = 0.02) { const edge = (l, best) => { const m = new Map(); for (const p of l) for (const [x, y] of walk(p, per, true)) { const i = Math.round(x / per); m.set(i, best(m.get(i) ?? y, y)); } return m; }, low = edge(A, Math.min), high = edge(B, Math.max), R = Math.ceil(gap / per); let need = -Infinity; for (const [i, y] of low) for (let d = -R; d <= R; d++) { const v = high.get(i + d); if (v !== undefined && Math.abs(d) * per < gap) need = Math.max(need, v - y + Math.sqrt(gap * gap - (d * per) ** 2)); } return need; }
export const areaOf = (p) => p.reduce((s, q, i) => { const r = p[(i + 1) % p.length]; return s + q[0] * r[1] - r[0] * q[1]; }, 0) / 2;
/** Turn, size and place: local points (y down, 100 wide) to the cloth (y up). */
export const placer = ({ at = [0, 0], size = 1, turn = 0, flip = false } = {}) => { const k = size / 100, c = Math.cos(rad(turn)), s = Math.sin(rad(turn)); const f = ([x, y]) => { const u = (flip ? -x : x) * k, v = -y * k; return [at[0] + u * c - v * s, at[1] + u * s + v * c]; }; f.path = (d) => (typeof d === "string" ? parsePath(d)[0].pts : d.length > 2 ? through(d) : d).map(f); f.scale = k; f.angle = (deg) => (flip ? 180 - deg : deg) + turn; return f; };

/** Is a point inside these outlines? Holes count as outside (even-odd). */
export function insideOf(polys) {
  const b = box(polys), rows = 64, h = Math.max(b.h, 1e-9) / rows, bins = Array.from({ length: rows }, () => []);
  for (const p of polys) for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; if (q[1] === r[1]) continue; const lo = Math.max(0, Math.floor((Math.min(q[1], r[1]) - b.y0) / h)), hi = Math.min(rows - 1, Math.floor((Math.max(q[1], r[1]) - b.y0) / h)); for (let k = lo; k <= hi; k++) bins[k].push([q[0], q[1], r[0], r[1]]); }
  const f = (x, y) => { if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) return false; let c = false; for (const [x0, y0, x1, y1] of bins[Math.min(rows - 1, Math.floor((y - b.y0) / h))]) if (y0 > y !== y1 > y && x < x0 + ((y - y0) * (x1 - x0)) / (y1 - y0)) c = !c; return c; };
  f.box = b; return f;
}
/** The pieces of a line that lie inside, each as [from, to] along it (in points, with fractions). */
export function runsIn(line, inside) {
  const out = [], at = (t) => { const i = Math.min(line.length - 2, Math.floor(t)); return mixP(line[i], line[i + 1], t - i); }, edge = (a, b, was) => { for (let k = 0; k < 9; k++) { const m = (a + b) / 2; if (inside(...at(m)) === was) a = m; else b = m; } return (a + b) / 2; };
  let was = inside(...line[0]), from = was ? 0 : null;
  for (let i = 1; i < line.length; i++) { const now = inside(...line[i]); if (now !== was) { const t = edge(i - 1, i, was); if (now) from = t; else { out.push([from, t]); from = null; } } was = now; }
  if (from !== null) out.push([from, line.length - 1]); return out;
}

/** A shape as a picture of cells, `per` cells to a unit. */
export function raster(polys, per, pad = 3) {
  const b = box(polys), w = Math.ceil(b.w * per) + pad * 2, h = Math.ceil(b.h * per) + pad * 2, on = new Uint8Array(w * h), x0 = b.x0 - pad / per, y0 = b.y0 - pad / per;
  for (let j = 0; j < h; j++) { const y = y0 + (j + 0.5) / per, xs = []; for (const p of polys) for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; if (q[1] > y !== r[1] > y) xs.push(q[0] + ((y - q[1]) * (r[0] - q[0])) / (r[1] - q[1])); } xs.sort((a, z) => a - z); for (let k = 0; k + 1 < xs.length; k += 2) for (let i = Math.max(0, Math.ceil((xs[k] - x0) * per - 0.5)); i <= Math.min(w - 1, (xs[k + 1] - x0) * per - 0.5); i++) on[j * w + i] = 1; }
  return { on, w, h, x0, y0, per, x: (i) => x0 + (i + 0.5) / per, y: (j) => y0 + (j + 0.5) / per };
}
/** How far each cell inside is from the edge, in cells (exact, Felzenszwalb and Huttenlocher). */
export function depth({ on, w, h }) {
  const BIG = 1e12, f = Float64Array.from(on, (v) => (v ? BIG : 0)), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), d = new Float64Array(n), line = new Float64Array(n);
  const one = (len, get, set) => { for (let i = 0; i < len; i++) line[i] = get(i); let k = 0; v[0] = 0; z[0] = -BIG; z[1] = BIG; for (let q = 1; q < len; q++) { let s; do { const r = v[k]; s = (line[q] + q * q - line[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k >= 0); k++; v[k] = q; z[k] = s; z[k + 1] = BIG; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + line[v[k]]; } for (let i = 0; i < len; i++) set(i, d[i]); };
  for (let x = 0; x < w; x++) one(h, (i) => f[i * w + x], (i, q) => { f[i * w + x] = q; }); for (let y = 0; y < h; y++) one(w, (i) => f[y * w + i], (i, q) => { f[y * w + i] = q; });
  return Float32Array.from(f, Math.sqrt);
}
/** Outlines of the parts of a picture of cells where the value passes `level`, smooth between cells. */
export function contours(value, w, h, level, place = (x, y) => [x, y]) {
  const next = new Map(), key = (x, y, down) => (y * w + x) * 2 + down, spot = new Map(), g = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : value[y * w + x]);
  const cut = (x, y, down) => { const k = key(x + 1, y + 1, down) + 1e9 * 0; if (!spot.has(k)) { const a = g(x, y), b = down ? g(x, y + 1) : g(x + 1, y), t = (level - a) / (b - a || 1e-9); spot.set(k, down ? [x, y + t] : [x + t, y]); } return k; };
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const a = g(x, y) >= level, b = g(x + 1, y) >= level, c = g(x + 1, y + 1) >= level, d = g(x, y + 1) >= level, code = a * 8 + b * 4 + c * 2 + d; if (code === 0 || code === 15) continue;
    const T = () => cut(x, y, 0), B = () => cut(x, y + 1, 0), L = () => cut(x, y, 1), R = () => cut(x + 1, y, 1), add = (p, q) => { if (!next.has(p)) next.set(p, []); next.get(p).push(q); };
    ({ 1: () => add(L(), B()), 2: () => add(B(), R()), 3: () => add(L(), R()), 4: () => add(R(), T()), 5: () => { add(L(), T()); add(R(), B()); }, 6: () => add(B(), T()), 7: () => add(L(), T()), 8: () => add(T(), L()), 9: () => add(T(), B()), 10: () => { add(T(), R()); add(B(), L()); }, 11: () => add(T(), R()), 12: () => add(R(), L()), 13: () => add(R(), B()), 14: () => add(B(), L()) })[code]();
  }
  const out = [];
  for (const [s, list] of next) while (list.length) { const p = [spot.get(s)]; let k = list.pop(); while (k !== s && p.length < 1e6) { p.push(spot.get(k)); const l = next.get(k); if (!l?.length) break; k = l.pop(); } if (p.length > 3) out.push(p.map(([x, y]) => place(x, y))); }
  return out;
}
/** Fewer points with the same shape (Douglas and Peucker). */
export function simplify(p, eps) {
  const keep = new Uint8Array(p.length); keep[0] = keep[p.length - 1] = 1; const todo = [[0, p.length - 1]];
  while (todo.length) { const [a, b] = todo.pop(); let far = 0, at = 0; const [x0, y0] = p[a], dx = p[b][0] - x0, dy = p[b][1] - y0, l = Math.hypot(dx, dy); for (let i = a + 1; i < b; i++) { const d = l < 1e-9 ? dist(p[i], p[a]) : Math.abs(dy * (p[i][0] - x0) - dx * (p[i][1] - y0)) / l; if (d > far) { far = d; at = i; } } if (far > eps) { keep[at] = 1; todo.push([a, at], [at, b]); } }
  return p.filter((_, i) => keep[i]);
}

/** The middle lines of a shape: [{ pts, r }], r the distance to the edge there. Short hairs at corners are left out. */
export function spine(polys, per) {
  const m = raster(polys, per), { w, h } = m, d = depth(m), s = m.on.slice(), N = [-w, -w + 1, 1, w + 1, w, w - 1, -1, -w - 1];
  for (let again = true; again; ) { again = false; for (const pass of [0, 1]) { const off = []; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const k = j * w + i; if (!s[k]) continue; const n = N.map((o) => s[k + o]), b = n.reduce((a, v) => a + v, 0); if (b < 2 || b > 6) continue; let a = 0; for (let q = 0; q < 8; q++) if (!n[q] && n[(q + 1) % 8]) a++; if (a !== 1) continue; if (pass ? n[0] * n[2] * n[6] || n[0] * n[4] * n[6] : n[0] * n[2] * n[4] || n[2] * n[4] * n[6]) continue; off.push(k); } for (const k of off) s[k] = 0; if (off.length) again = true; } }
  const near = (k) => N.map((o) => k + o).filter((q) => s[q]), cells = [...s.keys()].filter((k) => s[k]);
  for (const k of cells) { const n = N.flatMap((o, i) => (s[k + o] ? [i] : [])); if (n.length < 2) continue; const joined = (a, b) => { const g = Math.min(Math.abs(a - b), 8 - Math.abs(a - b)); return g === 1 || (g === 2 && a % 2 === 0); }, reach = [n[0]]; for (const a of reach) for (const b of n) if (!reach.includes(b) && joined(a, b)) reach.push(b); if (reach.length === n.length) s[k] = 0; } // the corners of a staircase: a cell whose neighbors touch each other anyway only makes a false crossing
  const live = cells.filter((k) => s[k]), deg = new Map(live.map((k) => [k, near(k).length])), node = (k) => deg.get(k) !== 2, seen = new Set(), lines = [];
  const follow = (a, b) => { const p = [a, b]; seen.add(`${a} ${b}`); let was = a, k = b; while (!node(k)) { const q = near(k).find((v) => v !== was && !(p.length === 2 && v === a)); if (q === undefined) break; was = k; k = q; p.push(k); if (k === p[0]) break; } seen.add(`${p.at(-1)} ${p.at(-2)}`); return p; };
  for (const k of live) if (node(k)) for (const q of near(k)) if (!seen.has(`${k} ${q}`)) lines.push(follow(k, q));
  const used = new Set(lines.flat()); for (const k of live) if (!used.has(k) && near(k).length) { const p = follow(k, near(k)[0]); p.forEach((q) => used.add(q)); lines.push([...p, k]); }
  const P = (k) => [m.x(k % w), m.y(Math.floor(k / w))], R = (k) => d[k] / per;
  let list = lines.filter((p) => p.length > 1).map((p) => ({ cells: p, a: p[0], b: p.at(-1) }));
  for (let again = true; again; ) { // drop hairs, then join what is left where two lines meet
    again = false; const ends = new Map(); for (const l of list) for (const e of [l.a, l.b]) ends.set(e, (ends.get(e) ?? 0) + 1);
    const hair = list.map((l) => ({ l, free: ends.get(l.a) === 1 ? l.b : ends.get(l.b) === 1 ? l.a : null, len: lengthOf(l.cells.map(P)) })).filter((q) => q.free !== null && ends.get(q.free) > 1 && q.len < R(q.free) * 1.25).sort((a, b) => a.len - b.len)[0];
    if (hair) { list = list.filter((l) => l !== hair.l); again = true; ends.set(hair.free, ends.get(hair.free) - 1); }
    for (const [e, n] of ends) if (n === 2) { const two = list.filter((l) => l.a === e || l.b === e); if (two.length !== 2) continue; const [p, q] = two, A = p.b === e ? p.cells : [...p.cells].reverse(), B = q.a === e ? q.cells : [...q.cells].reverse(), c = [...A, ...B.slice(1)]; list = list.filter((l) => l !== p && l !== q); list.push({ cells: c, a: c[0], b: c.at(-1) }); again = true; break; }
  }
  const meet = (e) => list.reduce((n, l) => n + (l.a === e) + (l.b === e), 0); // a ring with a stem on it isn't closed: the stem runs on into it
  return list.map((l) => ({ pts: l.cells.map(P), r: l.cells.map(R), closed: l.a === l.b && l.cells.length > 8 && meet(l.a) === 2, ends: [l.a, l.b] }));
}
/** Evens out a line that came from cells. */
export const calm = (p, times, closed = false) => { let q = p; for (let k = 0; k < times; k++) q = q.map((c, i) => { const a = q[i - 1] ?? (closed ? q.at(-2) : null), b = q[i + 1] ?? (closed ? q[1] : null); return a && b ? c.map((v, j) => (a[j] + 2 * v + b[j]) / 4) : c; }); return q; };
