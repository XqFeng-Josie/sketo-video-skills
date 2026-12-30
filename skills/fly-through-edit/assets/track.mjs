// Follows an opening from one picture of a clip to another, so it stays on its window while the camera shakes or pans.
// Small patches around it are matched (Lucas and Kanade, coarse to fine); the shift, turn and scale that most agree on wins.
const half = (a, w, h) => { const W = w >> 1, H = h >> 1, o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * w + 2 * x; o[y * W + x] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4; } return { a: o, w: W, h: H }; };
const pyramid = (a, w, h) => { const l = [{ a, w, h }]; while (l.length < 4 && l.at(-1).w > 60) { const p = l.at(-1); l.push(half(p.a, p.w, p.h)); } return l; };
const at = (L, x, y) => { x = Math.min(L.w - 1.001, Math.max(0, x)); y = Math.min(L.h - 1.001, Math.max(0, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * L.w + i; return (L.a[o] * (1 - u) + L.a[o + 1] * u) * (1 - v) + (L.a[o + L.w] * (1 - u) + L.a[o + L.w + 1] * u) * v; };
const R = 5;
function step(P, Q, [x, y], guess = [0, 0]) {
  let g = [guess[0] / 2 ** P.length, guess[1] / 2 ** P.length], worst = 0; for (let l = P.length - 1; l >= 0; l--) {
    const A = P[l], B = Q[l], cx = x / 2 ** l, cy = y / 2 ** l; g = g.map((v) => v * 2); let xx = 0, xy = 0, yy = 0; const gx = [], gy = [], v0 = []; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const dx = (at(A, cx + i + 1, cy + j) - at(A, cx + i - 1, cy + j)) / 2, dy = (at(A, cx + i, cy + j + 1) - at(A, cx + i, cy + j - 1)) / 2; gx.push(dx); gy.push(dy); v0.push(at(A, cx + i, cy + j)); xx += dx * dx; xy += dx * dy; yy += dy * dy; }
    const D = xx * yy - xy * xy, low = (xx + yy) / 2 - Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy); if (!l) worst = low; if (D < 1e-3) continue; for (let n = 0; n < 12; n++) { let bx = 0, by = 0, k = 0; for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++, k++) { const e = v0[k] - at(B, cx + g[0] + i, cy + g[1] + j); bx += e * gx[k]; by += e * gy[k]; } const ux = (yy * bx - xy * by) / D, uy = (xx * by - xy * bx) / D; g[0] += ux; g[1] += uy; if (Math.hypot(ux, uy) < 0.01) break; }
  } return { d: g, sure: worst / ((2 * R + 1) ** 2) };
}
/** Least squares for a shift, turn and scale: q = [a -b; b a] p + [x y]. */
function fit(l) { let n = 0, px = 0, py = 0, qx = 0, qy = 0; for (const { p, q, w } of l) { n += w; px += w * p[0]; py += w * p[1]; qx += w * q[0]; qy += w * q[1]; } px /= n; py /= n; qx /= n; qy /= n; let s = 0, a = 0, b = 0; for (const { p, q, w } of l) { const u = p[0] - px, v = p[1] - py, r = q[0] - qx, t = q[1] - qy; s += w * (u * u + v * v); a += w * (u * r + v * t); b += w * (u * t - v * r); } a /= s; b /= s; return { a, b, x: qx - a * px + b * py, y: qy - b * px - a * py }; }
export const NONE = { a: 1, b: 0, x: 0, y: 0 };
export const chain = (f, g) => ({ a: f.a * g.a - f.b * g.b, b: f.a * g.b + f.b * g.a, x: f.a * g.x - f.b * g.y + f.x, y: f.b * g.x + f.a * g.y + f.y }); // first g, then f
export const undo = (m) => { const k = m.a * m.a + m.b * m.b, a = m.a / k, b = -m.b / k; return { a, b, x: -(a * m.x - b * m.y), y: -(b * m.x + a * m.y) }; };
/** Where the things around [cx, cy, r] in grey picture A are in B. { a, b, x, y, ok }. inside(x, y): the view in the opening, which moves by itself and is left out. */
export function follow(A, B, w, h, [cx, cy, r], inside = (x, y) => Math.hypot(x - cx, y - cy) <= r * 0.92) {
  const P = pyramid(A, w, h), Q = pyramid(B, w, h), pts = [], far = Math.max(r * 2.1, 46), gap = Math.max(5, Math.min(far / 9, 14)); for (let y = cy - far; y <= cy + far; y += gap) for (let x = cx - far; x <= cx + far; x += gap) if (x > R + 1 && y > R + 1 && x < w - R - 2 && y < h - R - 2 && ![[0, 0], [-R, -R], [R, -R], [-R, R], [R, R]].some(([i, j]) => inside(x + i, y + j))) pts.push([x, y]);
  let l = []; for (const p of pts) { const f = step(P, Q, p); if (f.sure < 2) continue; const q = [p[0] + f.d[0], p[1] + f.d[1]], back = step(Q, P, q, [-f.d[0], -f.d[1]]); if (Math.hypot(back.d[0] + f.d[0], back.d[1] + f.d[1]) > 0.7) continue; l.push({ p, q, w: 1 }); }
  const same = () => pts.reduce((t, [x, y]) => t + Math.abs(at(P[0], x, y) - at(Q[0], x, y)), 0) / Math.max(1, pts.length) < 1.6; // nothing to hold on to, but nothing changed either
  if (l.length < 6) return { ...NONE, ok: same(), n: l.length }; let m = fit(l); const miss = ({ p, q }) => Math.hypot(m.a * p[0] - m.b * p[1] + m.x - q[0], m.b * p[0] + m.a * p[1] + m.y - q[1]);
  for (let k = 0; k < 8; k++) { const e = l.map(miss).sort((x, y) => x - y)[l.length >> 1]; for (const o of l) o.w = 1 / (1 + (miss(o) / Math.max(0.15, e * 1.5)) ** 2) ** 2; m = fit(l); }
  const good = l.filter((o) => miss(o) < 1.2).length; if (good >= 6 && good > l.length * 0.35) return { ...m, ok: true, n: good }; return { ...NONE, ok: same(), n: good };
}
