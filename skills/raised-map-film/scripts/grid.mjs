// Fields of numbers (heights, distances, masks): reading between the points, smoothing, enlarging, measuring.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const ease = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** w × h numbers, row 0 at the top. */
export class Grid {
  constructor(w, h, data = new Float32Array(w * h)) { this.w = w; this.h = h; this.d = data; }
  static from(w, h, fn) { const g = new Grid(w, h); for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) g.d[k] = fn(i, j); return g; }
  map(fn) { const g = new Grid(this.w, this.h); for (let k = 0; k < g.d.length; k++) g.d[k] = fn(this.d[k], k); return g; }
  copy() { return new Grid(this.w, this.h, this.d.slice()); }
  /** Straight between the four points around it. x and y count points. */
  at(x, y) {
    const { w, h, d } = this; x = clamp(x, 0, w - 1); y = clamp(y, 0, h - 1);
    const i = Math.min(w - 2, x | 0), j = Math.min(h - 2, y | 0), fx = x - i, fy = y - j, k = j * w + i;
    return (d[k] * (1 - fx) + d[k + 1] * fx) * (1 - fy) + (d[k + w] * (1 - fx) + d[k + w + 1] * fx) * fy;
  }
  /** The same by shares of the whole: u left to right, v top to bottom, 0 to 1. */
  uv(u, v) { return this.at(u * (this.w - 1), v * (this.h - 1)); }
  range() { let lo = Infinity, hi = -Infinity; for (const v of this.d) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; }
  /** The value that a share q of the field lies below. */
  share(q) { const step = Math.max(1, Math.floor(this.d.length / 40000)), a = []; for (let k = 0; k < this.d.length; k += step) a.push(this.d[k]); a.sort((x, y) => x - y); return a[Math.round(q * (a.length - 1))]; }
}

const catmull = (t) => { const t2 = t * t, t3 = t2 * t; return [-0.5 * t + t2 - 0.5 * t3, 1 - 2.5 * t2 + 1.5 * t3, 0.5 * t + 2 * t2 - 1.5 * t3, -0.5 * t2 + 0.5 * t3]; };
/** Another number of points, along a curve between the old ones, so slopes stay smooth. */
export function resize(g, w, h) {
  const { d } = g, W = g.w, H = g.h, half = new Float32Array(w * H), out = new Grid(w, h);
  const plan = (n, N) => Array.from({ length: n }, (_, i) => { const x = n > 1 ? (i * (N - 1)) / (n - 1) : 0, k = Math.min(N - 2, Math.floor(x)); return { k, c: catmull(x - k) }; });
  const px = plan(w, W), py = plan(h, H);
  for (let i = 0; i < w; i++) { const { k, c } = px[i], a = Math.max(0, k - 1), b = k, e = Math.min(W - 1, k + 1), f = Math.min(W - 1, k + 2); for (let j = 0; j < H; j++) { const r = j * W; half[j * w + i] = d[r + a] * c[0] + d[r + b] * c[1] + d[r + e] * c[2] + d[r + f] * c[3]; } }
  for (let j = 0; j < h; j++) { const { k, c } = py[j], a = Math.max(0, k - 1) * w, b = k * w, e = Math.min(H - 1, k + 1) * w, f = Math.min(H - 1, k + 2) * w; for (let i = 0; i < w; i++) out.d[j * w + i] = half[a + i] * c[0] + half[b + i] * c[1] + half[e + i] * c[2] + half[f + i] * c[3]; }
  return out;
}

/** Smooths over about `r` points (three passes of a running mean, close to a bell curve). */
export function blur(g, r) {
  if (!(r > 0.25)) return g.copy();
  const { w, h } = g; let a = g.d.slice(), b = new Float32Array(a.length);
  const ideal = Math.sqrt((12 * r * r) / 3 + 1), lo = Math.max(0, Math.floor((ideal - 1) / 2)), frac = clamp((ideal - (2 * lo + 1)) / 2, 0, 1); // the ends of each window count for a part, so any r works
  const pass = (src, dst, n, m, sn, sm) => { for (let q = 0; q < m; q++) { const o = q * sm, get = (i) => src[o + Math.min(n - 1, Math.max(0, i)) * sn]; let s = 0; for (let i = -lo; i <= lo; i++) s += get(i); for (let i = 0; i < n; i++) { dst[o + i * sn] = (s + frac * (get(i - lo - 1) + get(i + lo + 1))) / (2 * lo + 1 + 2 * frac); s += get(i + lo + 1) - get(i - lo); } } };
  for (let k = 0; k < 3; k++) { pass(a, b, w, h, 1, w); pass(b, a, h, w, w, 1); }
  return new Grid(w, h, a);
}

/** How far each point is from the nearest point where inside(k) is true, in points. */
export function distance(w, h, inside) {
  const INF = 1e12, f = new Float64Array(w * h), out = new Grid(w, h);
  for (let k = 0; k < f.length; k++) f[k] = inside(k) ? 0 : INF;
  const line = (n, o, s) => { // lower envelope of parabolas (Felzenszwalb and Huttenlocher)
    const v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n); let k = 0; for (let i = 0; i < n; i++) g[i] = f[o + i * s]; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < n; q++) { let x = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); while (x <= z[k]) { k--; x = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k]); } v[++k] = q; z[k] = x; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; f[o + q * s] = (q - v[k]) ** 2 + g[v[k]]; }
  };
  for (let i = 0; i < w; i++) line(h, i, w); for (let j = 0; j < h; j++) line(w, j * w, 1);
  for (let k = 0; k < f.length; k++) out.d[k] = Math.sqrt(Math.min(f[k], INF)); return out;
}

/** Repeatable chance: the same seed gives the same numbers. */
export function chance(seed = 1) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
/** Smooth noise from -1 to 1 with `octaves` layers. */
export function noise(seed = 1) {
  const r = chance(seed), p = new Uint8Array(512), gx = new Float32Array(256), gy = new Float32Array(256), order = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } for (let i = 0; i < 512; i++) p[i] = order[i & 255]; for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const one = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), g = (i, j, dx, dy) => { const k = p[(p[i & 255] + j) & 255]; return gx[k] * dx + gy[k] * dy; }; return lerp(lerp(g(xi, yi, fx, fy), g(xi + 1, yi, fx - 1, fy), u), lerp(g(xi, yi + 1, fx, fy - 1), g(xi + 1, yi + 1, fx - 1, fy - 1), u), v) * 1.5; };
  return (x, y, octaves = 1, gain = 0.5) => { let s = 0, a = 1, n = 0; for (let k = 0; k < octaves; k++) { s += a * one(x + k * 17.3, y - k * 9.1); n += a; a *= gain; x *= 2; y *= 2; } return s / n; };
}
