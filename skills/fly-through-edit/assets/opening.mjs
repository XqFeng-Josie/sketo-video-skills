// Finds the opening a shot is left through, and measures it. A picture here is { d: RGBA bytes, w, h }.
const LEVELS = [6, 8, 11, 15, 20, 26, 33, 41, 50, 60];

/** Every point joined to (x, y) whose color stays within `tol` of the color there. 1 = in. */
export function flood({ d, w, h }, x, y, tol) {
  x = Math.min(w - 2, Math.max(1, Math.round(x))); y = Math.min(h - 2, Math.max(1, Math.round(y))); const c = [0, 0, 0]; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (let k = 0; k < 3; k++) c[k] += d[((y + j) * w + x + i) * 4 + k] / 9;
  const m = new Uint8Array(w * h), like = (i) => Math.abs(d[i * 4] - c[0]) <= tol && Math.abs(d[i * 4 + 1] - c[1]) <= tol && Math.abs(d[i * 4 + 2] - c[2]) <= tol, todo = [y * w + x]; m[todo[0]] = 1;
  while (todo.length) { const i = todo.pop(), px = i % w; if (px > 0 && !m[i - 1] && like(i - 1)) { m[i - 1] = 1; todo.push(i - 1); } if (px < w - 1 && !m[i + 1] && like(i + 1)) { m[i + 1] = 1; todo.push(i + 1); } if (i >= w && !m[i - w] && like(i - w)) { m[i - w] = 1; todo.push(i - w); } if (i < w * (h - 1) && !m[i + w] && like(i + w)) { m[i + w] = 1; todo.push(i + w); } }
  return m;
}
const area = (m) => { let n = 0; for (const v of m) n += v; return n; };
/** Whether an area runs off the picture: along most of one side, or out at two opposite ones. Being cut off by one side is fine. */
const runsOff = (m, w, h) => { const t = [0, 0, 0, 0]; for (let x = 0; x < w; x++) { t[0] += m[x] / w; t[1] += m[(h - 1) * w + x] / w; } for (let y = 0; y < h; y++) { t[2] += m[y * w] / h; t[3] += m[y * w + w - 1] / h; } return Math.max(...t) > 0.7 || Math.min(t[0], t[1]) > 0.02 || Math.min(t[2], t[3]) > 0.02 || area(m) > w * h * 0.6; };

/** The same, choosing how far the color may stray by itself: the widest setting at which the area has stopped growing, before it leaks out. */
export function spread(im, x, y, tol = null) {
  const { w, h } = im, out = (m, t, leaks) => ({ mask: solid(m, w, h), tol: t, leaks }); if (tol) { const m = flood(im, x, y, tol); return out(m, tol, runsOff(m, w, h)); }
  const l = []; for (const t of LEVELS) { const m = flood(im, x, y, t), n = area(m); if (runsOff(m, w, h)) break; l.push({ m, t, n }); } if (!l.length) return out(flood(im, x, y, LEVELS[0]), LEVELS[0], true);
  let best = l.at(-1), score = Infinity; for (let i = 0; i < l.length; i++) { if (l[i].n < Math.max(40, l.at(-1).n * 0.12)) continue; const a = l[Math.max(0, i - 1)].n, b = l[Math.min(l.length - 1, i + 1)].n, s = (b - a) / l[i].n - i * 0.012; if (s < score) { score = s; best = l[i]; } }
  return out(best.m, best.t, false);
}
/** Without islands: everything the outside can't reach belongs to the opening. */
export function solid(m, w, h) {
  const out = new Uint8Array(w * h), todo = [], add = (i) => { if (!m[i] && !out[i]) { out[i] = 1; todo.push(i); } }; for (let x = 0; x < w; x++) { add(x); add((h - 1) * w + x); } for (let y = 0; y < h; y++) { add(y * w); add(y * w + w - 1); }
  while (todo.length) { const i = todo.pop(), x = i % w; if (x > 0) add(i - 1); if (x < w - 1) add(i + 1); if (i >= w) add(i - w); if (i < w * (h - 1)) add(i + w); } for (let i = 0; i < out.length; i++) out[i] = out[i] ? 0 : 1; return out;
}
export function bounds(m, w, h) { let x0 = w, y0 = h, x1 = -1, y1 = -1, n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (m[y * w + x]) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return n ? { x0, y0, x1: x1 + 1, y1: y1 + 1, n } : null; }

/** A mask made of whole pixels -> a smooth outline as a fine distance field. `k` = frame points per mask pixel; the field lies at frame points. */
export function outline(m, w, h, k, grow = 0, cells = 720) {
  let a = Float32Array.from(m), b = new Float32Array(a.length); const r = 2, run = (src, dst, n, st, rows, row) => { for (let j = 0; j < rows; j++) { const o = j * row, v = (i) => src[o + Math.min(n - 1, Math.max(0, i)) * st]; let s = 0; for (let i = -r; i <= r; i++) s += v(i); for (let i = 0; i < n; i++) { dst[o + i * st] = s / (2 * r + 1); s += v(i + r + 1) - v(i - r); } } }; for (let n = 0; n < 2; n++) { run(a, b, w, 1, h, w); run(b, a, h, w, w, 1); }
  const q = bounds(m, w, h); if (!q) return null; const pad = Math.ceil(Math.max(q.x1 - q.x0, q.y1 - q.y0) * 0.15) + 4, x0 = q.x0 - pad, y0 = q.y0 - pad, bw = q.x1 - q.x0 + 2 * pad, bh = q.y1 - q.y0 + 2 * pad, s = Math.max(bw, bh) / cells, W = Math.ceil(bw / s), H = Math.ceil(bh / s), M = new Float32Array(W * H), at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : a[y * w + x]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = x0 + (x + 0.5) * s - 0.5, v = y0 + (y + 0.5) * s - 0.5, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; M[y * W + x] = (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g; }
  const sd = edge(M, W, H, s * k); if (grow) for (let i = 0; i < sd.length; i++) sd[i] += grow; return { sd, x: x0 * k, y: y0 * k, s: s * k, w: W, h: H };
}

/** Distance to the edge in every cell, positive inside, in units of `s` per cell (Felzenszwalb and Huttenlocher's exact transform). */
export function field(m, w, h, s = 1) {
  const INF = 1e12, far = (want) => { const f = new Float64Array(w * h); for (let i = 0; i < f.length; i++) f[i] = m[i] === want ? 0 : INF; const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
    const line = (o, st, len) => { for (let i = 0; i < len; i++) g[i] = f[o + i * st]; let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < len; q++) { let t; do { const p = v[k]; t = (g[q] + q * q - g[p] - p * p) / (2 * q - 2 * p); } while (t <= z[k] && --k >= 0); k++; v[k] = q; z[k] = t; z[k + 1] = INF; } k = 0; for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; f[o + q * st] = (q - v[k]) ** 2 + g[v[k]]; } };
    for (let x = 0; x < w; x++) line(x, w, h); for (let y = 0; y < h; y++) line(y * w, 1, w); return f; };
  const a = far(0), b = far(1), out = new Float32Array(w * h); for (let i = 0; i < out.length; i++) out[i] = (m[i] ? Math.sqrt(a[i]) - 0.5 : 0.5 - Math.sqrt(b[i])) * s; return out;
}
/** The same from soft cells (how much of each lies inside, 0 to 1): measured to the line where half is in, so a slanted or round edge has no steps. */
export function edge(c, w, h, s = 1) {
  const L = [], d = new Float32Array(w * h).fill(1e9), of = new Int32Array(w * h).fill(-1), near = (i, x, y, g) => { if (g < 0) return; const o = g * 4, ax = L[o], ay = L[o + 1], bx = L[o + 2] - ax, by = L[o + 3] - ay, l = bx * bx + by * by, t = l > 0 ? Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by) / l)) : 0, q = Math.hypot(x - ax - t * bx, y - ay - t * by); if (q < d[i]) { d[i] = q; of[i] = g; } };
  for (let y = 0; y + 1 < h; y++) for (let x = 0; x + 1 < w; x++) {
    const i = y * w + x, a = c[i] - 0.5, b = c[i + 1] - 0.5, e = c[i + w + 1] - 0.5, f = c[i + w] - 0.5, P = []; if (a > 0 === b > 0 && b > 0 === e > 0 && e > 0 === f > 0) continue;
    if (a > 0 !== b > 0) P.push(x + a / (a - b), y); if (b > 0 !== e > 0) P.push(x + 1, y + b / (b - e)); if (f > 0 !== e > 0) P.push(x + f / (f - e), y + 1); if (a > 0 !== f > 0) P.push(x, y + a / (a - f));
    for (let k = 0; k < P.length; k += 4) { const g = L.length / 4; L.push(P[k], P[k + 1], P[k + 2], P[k + 3]); near(i, x, y, g); near(i + 1, x + 1, y, g); near(i + w, x, y + 1, g); near(i + w + 1, x + 1, y + 1, g); }
  }
  const row = (y, up) => { const o = y * w, v = o + up * w; if (y + up >= 0 && y + up < h) for (let x = 0; x < w; x++) { near(o + x, x, y, of[v + x]); if (x) near(o + x, x, y, of[v + x - 1]); if (x < w - 1) near(o + x, x, y, of[v + x + 1]); } for (let x = 1; x < w; x++) near(o + x, x, y, of[o + x - 1]); for (let x = w - 2; x >= 0; x--) near(o + x, x, y, of[o + x + 1]); };
  for (let y = 0; y < h; y++) row(y, -1); for (let y = h - 1; y >= 0; y--) row(y, 1); const out = new Float32Array(w * h), most = L.length ? Infinity : Math.max(w, h); for (let i = 0; i < out.length; i++) out[i] = (c[i] > 0.5 ? 1 : -1) * Math.min(d[i], most) * s; return out;
}
/** A field is { sd, x, y, s, w, h }: cell (i, j) lies at x + (i + .5) s, y + (j + .5) s. */
export function sample(F, px, py) { const i = (px - F.x) / F.s - 0.5, j = (py - F.y) / F.s - 0.5; if (i < 0 || j < 0 || i > F.w - 1 || j > F.h - 1) return -1; const a = Math.floor(i), b = Math.floor(j), u = i - a, v = j - b, q = (x, y) => F.sd[Math.min(F.h - 1, y) * F.w + Math.min(F.w - 1, x)]; return (q(a, b) * (1 - u) + q(a + 1, b) * u) * (1 - v) + (q(a, b + 1) * (1 - u) + q(a + 1, b + 1) * u) * v; }
/** The middle: as far from every edge as it gets; in a long opening, halfway along. */
export function deepest(F) {
  let r = -Infinity, X = 0, Y = 0, n = 0; for (let i = 0; i < F.sd.length; i++) { if (F.sd[i] > r) r = F.sd[i]; if (F.sd[i] > 0) { X += i % F.w; Y += Math.floor(i / F.w); n++; } } X /= n; Y /= n; let at = 0, near = Infinity; for (let i = 0; i < F.sd.length; i++) if (F.sd[i] >= r * 0.96) { const d = (i % F.w - X) ** 2 + (Math.floor(i / F.w) - Y) ** 2; if (d < near) { near = d; at = i; } }
  return { p: [F.x + ((at % F.w) + 0.5) * F.s, F.y + (Math.floor(at / F.w) + 0.5) * F.s], r };
}
/** How many times closer the camera has to go until the whole screen fits inside the opening, with some to spare. */
export function reach(F, p, roll, W, H) {
  const c = Math.cos((roll * Math.PI) / 180), s = Math.sin((roll * Math.PI) / 180), rim = []; for (let i = 0; i <= 24; i++) rim.push([(i / 24) * W, 0], [(i / 24) * W, H]); for (let i = 0; i <= 14; i++) rim.push([0, (i / 14) * H], [W, (i / 14) * H]);
  const e = rim.map(([x, y]) => [x - W / 2, y - H / 2]).map(([x, y]) => [c * x - s * y, s * x + c * y]); let z = 1.2; for (; z < 2000; z *= 1.03) if (e.every(([x, y]) => sample(F, p[0] + x / z, p[1] + y / z) > 0)) break; return z * 1.12;
}

/** Openings worth looking at: closed areas of one color, neither tiny nor huge, that stand out from what is around them. */
export function candidates(im, most = 6) {
  const { d, w, h } = im, seen = new Uint8Array(w * h), out = [], step = Math.max(4, Math.round(Math.min(w, h) / 22));
  for (let y = step; y < h - step; y += step) for (let x = step; x < w - step; x += step) {
    if (seen[y * w + x]) continue; const s = spread(im, x, y); if (s.leaks) continue; const b = bounds(s.mask, w, h); if (!b || b.n < w * h * 0.0025 || b.n > w * h * 0.4) continue; for (let i = 0; i < seen.length; i++) seen[i] |= s.mask[i];
    const bw = b.x1 - b.x0, bh = b.y1 - b.y0, F = field(s.mask, w, h), { p, r } = deepest({ sd: F, x: 0, y: 0, s: 1, w, h }), full = b.n / (bw * bh), fat = (2 * r) / Math.min(bw, bh), IN = [0, 0, 0], RIM = [0, 0, 0]; let ni = 0, nr = 0;
    for (let i = 0; i < F.length; i++) if (F[i] > 1) { ni++; for (let k = 0; k < 3; k++) IN[k] += d[i * 4 + k]; } else if (F[i] < -1.5 && F[i] > -5) { nr++; for (let k = 0; k < 3; k++) RIM[k] += d[i * 4 + k]; } const apart = Math.hypot(...IN.map((v, k) => v / ni - RIM[k] / nr)) / 255;
    let edge = 0; for (let i = 0; i < F.length; i++) if (F[i] > 0 && F[i] < 1) edge++; const sides = (b.x0 < 2) + (b.y0 < 2) + (b.x1 > w - 2) + (b.y1 > h - 2), neat = Math.min(1, (4 * Math.PI * b.n) / (edge * edge) / 0.5); // 1 for a disc or a window, near 0 for a frayed scrap
    if (full < 0.4 || fat < 0.45 || apart < 0.08 || r < 4 || neat < 0.4 || sides > 1) continue; out.push({ at: [+(p[0] / w).toFixed(3), +(p[1] / h).toFixed(3)], tol: s.tol, size: b.n / (w * h), mask: s.mask, box: b, score: full * fat * neat * (sides ? 0.7 : 1) * Math.sqrt(apart) * Math.min(1, Math.sqrt(b.n / (w * h * 0.03))) });
  }
  out.sort((a, b) => b.score - a.score); const kept = []; for (const c of out) if (kept.length < most && !kept.some((q) => Math.hypot((q.at[0] - c.at[0]) * w, (q.at[1] - c.at[1]) * h) < step * 1.5)) kept.push(c); return kept;
}

const TURNS = 240;
/** An outline as 240 points, one in every direction from its middle; null when a ray would leave it twice. */
export function rays(pts) {
  let A = 0, cx = 0, cy = 0; const n = pts.length; for (let i = 0; i < n; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % n], c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; } if (Math.abs(A) < 1e-6) return null; cx /= 3 * A; cy /= 3 * A;
  const out = []; for (let k = 0; k < TURNS; k++) { const t = (k / TURNS) * 2 * Math.PI, dx = Math.cos(t), dy = Math.sin(t), hits = []; for (let i = 0; i < n; i++) { const [ax, ay] = pts[i], ex = pts[(i + 1) % n][0] - ax, ey = pts[(i + 1) % n][1] - ay, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue; const r = ((ax - cx) * ey - (ay - cy) * ex) / den, u = ((ax - cx) * dy - (ay - cy) * dx) / den; if (r > 0 && u >= 0 && u < 1) hits.push(r); } if (hits.length !== 1) { const h = [...new Set(hits.map((v) => v.toFixed(2)))]; if (h.length !== 1) return null; } out.push([cx + dx * hits[0], cy + dy * hits[0]]); } out.middle = [cx, cy]; return out;
}
/**
 * Moves a roughly placed outline onto the strongest edge near it: in every direction the edge may lie up to `room` further
 * in or out, neighbours have to agree, and staying where it was put costs nothing. The best way round is found exactly
 * (dynamic programming, twice round so the ends meet).
 */
export function snap(im, pts, room = 0.16) {
  const R = rays(pts); if (!R) return pts; const { d, w, h } = im, [cx, cy] = R.middle, K = 33, mid = (K - 1) / 2, f = (j) => 1 + ((j - mid) / mid) * room, px = (x, y, c) => { x = Math.min(w - 1.01, Math.max(0, x)); y = Math.min(h - 1.01, Math.max(0, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = (j * w + i) * 4 + c; return (d[o] * (1 - u) + d[o + 4] * u) * (1 - v) + (d[o + w * 4] * (1 - u) + d[o + w * 4 + 4] * u) * v; };
  const E = R.map(([x, y]) => { const r = Math.hypot(x - cx, y - cy), dx = (x - cx) / r, dy = (y - cy) / r, s = Math.max(1.5, (r * room) / mid); return Array.from({ length: K }, (_, j) => { const q = r * f(j); let e = 0; for (let c = 0; c < 3; c++) { const a = px(cx + dx * (q - s), cy + dy * (q - s), c) + px(cx + dx * (q - 2 * s), cy + dy * (q - 2 * s), c), b = px(cx + dx * (q + s), cy + dy * (q + s), c) + px(cx + dx * (q + 2 * s), cy + dy * (q + 2 * s), c); e += (a - b) ** 2; } return Math.sqrt(e) / 2; }); });
  const top = E.flat().sort((a, b) => b - a)[Math.floor(TURNS * K * 0.04)]; if (top < 9) return R; const N = TURNS * 2, cost = new Float64Array(N * K), from = new Int16Array(N * K), own = (n, j) => -Math.min(1, E[n % TURNS][j] / top) + 0.25 * ((j - mid) / mid) ** 2; for (let j = 0; j < K; j++) cost[j] = own(0, j);
  for (let n = 1; n < N; n++) for (let j = 0; j < K; j++) { let b = Infinity, at = j; for (let i = Math.max(0, j - 3); i <= Math.min(K - 1, j + 3); i++) { const c = cost[(n - 1) * K + i] + 0.16 * Math.abs(i - j); if (c < b) { b = c; at = i; } } cost[n * K + j] = b + own(n, j); from[n * K + j] = at; }
  let j = 0; for (let i = 1; i < K; i++) if (cost[(N - 1) * K + i] < cost[(N - 1) * K + j]) j = i; const pick = new Array(N); for (let n = N - 1; n >= 0; n--) { pick[n] = j; j = from[n * K + j]; } return R.map(([x, y], k) => { const n = k < TURNS / 2 ? k + TURNS : k, a = [-1, 0, 1].map((o) => f(pick[Math.min(N - 1, n + o)])), q = (a[0] + 2 * a[1] + a[2]) / 4; return [cx + (x - cx) * q, cy + (y - cy) * q]; });
}

/** The ellipse that lies best along the points. A stretch that strayed (a seam, a shadow) counts for little. */
export function oval(pts) {
  const n = pts.length, mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n, r = Math.sqrt(pts.reduce((s, p) => s + (p[0] - mx) ** 2 + (p[1] - my) ** 2, 0) / n), P = pts.map((p) => [(p[0] - mx) / r, (p[1] - my) / r]);
  const fit = (w) => { // a x² + b xy + c y² + d x + e y = 1, by weighted least squares
    const M = Array.from({ length: 5 }, () => new Float64Array(6)); for (let i = 0; i < n; i++) { const [x, y] = P[i], q = [x * x, x * y, y * y, x, y, 1]; for (let a = 0; a < 5; a++) for (let b = 0; b < 6; b++) M[a][b] += w[i] * q[a] * q[b]; }
    for (let a = 0; a < 5; a++) { let t = a; for (let b = a + 1; b < 5; b++) if (Math.abs(M[b][a]) > Math.abs(M[t][a])) t = b; [M[a], M[t]] = [M[t], M[a]]; if (Math.abs(M[a][a]) < 1e-12) return null; for (let b = 0; b < 5; b++) if (b !== a) { const f = M[b][a] / M[a][a]; for (let c = a; c < 6; c++) M[b][c] -= f * M[a][c]; } }
    const [a, b, c, d, e] = M.map((m, i) => m[5] / m[i]), det = 4 * a * c - b * b; if (!(det > 0)) return null; const cx = (b * e - 2 * c * d) / det, cy = (b * d - 2 * a * e) / det, F = 1 + a * cx * cx + b * cx * cy + c * cy * cy, turn = 0.5 * Math.atan2(b, a - c), k = Math.hypot(a - c, b), u = Math.sqrt((2 * F) / (a + c + k)), v = Math.sqrt((2 * F) / (a + c - k)); if (!(u > 0 && v > 0)) return null;
    const C = Math.cos(turn), S = Math.sin(turn), miss = P.map(([x, y]) => Math.abs(Math.hypot(((x - cx) * C + (y - cy) * S) / u, ((y - cy) * C - (x - cx) * S) / v) - 1)); return { cx, cy, u, v, C, S, miss, mid: [...miss].sort((x, y) => x - y)[Math.floor(n * 0.6)] };
  };
  // once with everything, and once without each quarter of the way round: the one most points agree with wins
  let E = fit(new Float64Array(n).fill(1)); for (let s = 0; s < 12; s++) { const e = fit(Float64Array.from({ length: n }, (_, i) => ((i - (s * n) / 12 + n) % n < n / 4 ? 0 : 1))); if (e && (!E || e.mid < E.mid)) E = e; } if (!E) return pts;
  for (let go = 0; go < 5; go++) { const near = 2.5 * E.mid + 0.003, e = fit(Float64Array.from(E.miss, (m) => 1 / (1 + (m / near) ** 4))); if (!e) break; E = e; } const { cx, cy, u, v, C, S } = E; return Array.from({ length: n }, (_, i) => { const t = (i / n) * 2 * Math.PI, x = u * Math.cos(t), y = v * Math.sin(t); return [mx + r * (cx + x * C - y * S), my + r * (cy + x * S + y * C)]; });
}

/** The four straight sides that lie best along the points, given roughly where the corners are; the corners as they were if that fails. */
export function quad(pts, corners) {
  const lines = corners.map((a, i) => { const b = corners[(i + 1) % 4], dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy), t = [dx / len, dy / len], side = Math.min(...corners.map((c, j) => Math.hypot(corners[(j + 1) % 4][0] - c[0], corners[(j + 1) % 4][1] - c[1]))), P = pts.filter((p) => { const u = ((p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1]) / len, v = Math.abs((p[1] - a[1]) * t[0] - (p[0] - a[0]) * t[1]); return u > 0.1 && u < 0.9 && v < side * 0.22; }); if (P.length < 6) return null;
    // y = m x + c along the side, from every pair far enough apart: the middle one of all, so a third of the points may be wrong
    const Q = P.map((p) => [(p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1], (p[1] - a[1]) * t[0] - (p[0] - a[0]) * t[1]]), ms = []; for (let j = 0; j < Q.length; j++) for (let k = j + 1; k < Q.length; k++) if (Math.abs(Q[k][0] - Q[j][0]) > len * 0.25) ms.push((Q[k][1] - Q[j][1]) / (Q[k][0] - Q[j][0])); const mid = (l) => l.sort((x, y) => x - y)[l.length >> 1]; if (!ms.length) return null; const m = mid(ms), c = mid(Q.map(([x, y]) => y - m * x)); return { o: [a[0] - t[1] * c, a[1] + t[0] * c], d: [t[0] - t[1] * m, t[1] + t[0] * m], len }; });
  if (lines.some((l) => !l)) return corners; const out = corners.map((c, i) => { const L = lines[(i + 3) % 4], M = lines[i], den = L.d[0] * M.d[1] - L.d[1] * M.d[0]; if (Math.abs(den) < 0.1) return null; const s = ((M.o[0] - L.o[0]) * M.d[1] - (M.o[1] - L.o[1]) * M.d[0]) / den; return [L.o[0] + s * L.d[0], L.o[1] + s * L.d[1]]; }); return out.every((p, i) => p && Math.hypot(p[0] - corners[i][0], p[1] - corners[i][1]) < 0.3 * Math.min(lines[i].len, lines[(i + 3) % 4].len)) ? out : corners;
}
/** The same corners, rounded with radius r. */
export function rounded(c, r) {
  if (!(r > 0)) return c; const n = c.length, k = 1 - 0.5523; return c.flatMap((p, i) => { const go = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), e = Math.min(r, l / 2) / l; return (f) => [p[0] + (q[0] - p[0]) * e * f, p[1] + (q[1] - p[1]) * e * f]; }, a = go(c[(i + n - 1) % n]), b = go(c[(i + 1) % n]), [A, B, C, D] = [a(1), a(k), b(k), b(1)]; return Array.from({ length: 11 }, (_, j) => { const t = j / 10, u = 1 - t; return [0, 1].map((z) => u ** 3 * A[z] + 3 * u * u * t * B[z] + 3 * u * t * t * C[z] + t ** 3 * D[z]); }); });
}
/** If a found area is as good as an ellipse (the moon, a cup, a plate), that ellipse as points; otherwise null. */
export function roundish(m, w, h) {
  const b = bounds(m, w, h); if (!b || b.x0 <= 1 || b.y0 <= 1 || b.x1 >= w - 1 || b.y1 >= h - 1 || b.n < 60) return null; const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, far = Math.hypot(b.x1 - b.x0, b.y1 - b.y0) / 2 + 2, pts = [];
  for (let k = 0; k < TURNS; k++) { const t = (k / TURNS) * 2 * Math.PI, dx = Math.cos(t), dy = Math.sin(t); let r = far; for (; r > 0; r -= 0.5) { const x = Math.floor(cx + dx * r), y = Math.floor(cy + dy * r); if (x >= 0 && y >= 0 && x < w && y < h && m[y * w + x]) break; } if (r <= 0) return null; pts.push([cx + dx * r, cy + dy * r]); }
  const e = oval(pts), step = Math.max(1, Math.round((b.x1 - b.x0) / 160)); let both = 0, any = 0; const inside = (x, y) => { let on = false; for (let i = 0, j = e.length - 1; i < e.length; j = i++) { const [ax, ay] = e[i], [bx, by] = e[j]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) on = !on; } return on; }, p = Math.ceil((b.x1 - b.x0) * 0.1);
  for (let y = Math.max(0, b.y0 - p); y < Math.min(h, b.y1 + p); y += step) for (let x = Math.max(0, b.x0 - p); x < Math.min(w, b.x1 + p); x += step) { const a = m[y * w + x] === 1, c = inside(x + 0.5, y + 0.5); if (a && c) both++; if (a || c) any++; } return both / any > 0.95 ? e : null;
}
