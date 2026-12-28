// One camera for the whole film. Every screenshot is placed on one endless flat plane so that the region
// matched at a cut lies exactly on the region it follows. The camera is one smooth function of time over
// that plane, and a cut only changes which picture is drawn. Position, direction and speed therefore
// match by construction; report() measures it from the matrices that are really drawn.

/** Weighted least squares on a chain of N values; rows couple neighbours only, so the system is banded. */
export function chain(N, rows, band = 4) {
  const A = Array.from({ length: N }, () => new Float64Array(band + 1)), b = new Float64Array(N);
  for (const [i0, c, rhs, w] of rows) for (let p = 0; p < c.length; p++) { const i = i0 + p; b[i] += w * c[p] * rhs; for (let q = 0; q <= p; q++) A[i][p - q] += w * c[p] * c[q]; }
  for (let i = 0; i < N; i++) { // banded Cholesky, lower part, A[i][d] = L[i][i-d]
    for (let d = Math.min(band, i); d >= 0; d--) { const j = i - d; let s = A[i][d]; for (let k = Math.max(0, i - band, j - band); k < j; k++) s -= A[i][i - k] * A[j][j - k]; if (d) A[i][d] = s / A[j][0]; else { if (!(s > 0)) throw new Error("camera plan is not solvable at frame " + i); A[i][0] = Math.sqrt(s); } }
  }
  const x = new Float64Array(N);
  for (let i = 0; i < N; i++) { let s = b[i]; for (let d = 1; d <= Math.min(band, i); d++) s -= A[i][d] * x[i - d]; x[i] = s / A[i][0]; }
  for (let i = N - 1; i >= 0; i--) { let s = x[i]; for (let d = 1; d <= band && i + d < N; d++) s -= A[i + d][d] * x[i + d]; x[i] = s / A[i][0]; }
  return x;
}

const ctr = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
/** Place every shot on the world plane (the first shot's own coordinates). */
export function placeShots(shots) {
  let S = 1, O = [0, 0];
  return shots.map((s, k) => {
    if (k) { const a = s.match.from, b = s.match.to, ca = ctr(a), cb = ctr(b), S2 = S * (s.match.by === "height" ? b[3] / a[3] : b[2] / a[2]); O = [O[0] + ca[0] / S - cb[0] / S2, O[1] + ca[1] / S - cb[1] / S2]; S = S2; }
    return { ...s, S, O: [...O] };
  });
}

export function plan(film) {
  const { fps, seconds, size: [W, H] } = film, N = Math.round(seconds * fps) + 1, shots = placeShots(film.shots), F = film.focal ?? 1.25 * Math.max(W, H);
  const byId = Object.fromEntries(shots.map((s) => [s.id, s]));
  const settle = Math.round(film.settle * fps), jerk = film.stiffness ?? 1;
  const keys = film.keys.map((k) => { const s = byId[k.shot]; return { ...k, i: Math.round(k.t * fps), L: Math.log(k.z * s.S), w: [s.O[0] + k.at[0] / s.S, s.O[1] + k.at[1] / s.S] }; });
  // a key may only ask for a view that lies inside its screenshot, and at a cut inside both screenshots
  const nudged = [];
  for (const k of keys) { const s = byId[k.shot], n = shots.indexOf(s), both = Math.abs(k.t - s.from) < 1e-3 && n > 0 ? [n - 1, n] : [n]; 
    const st1 = { W, H, F, N: 2, fps, shots, z: [Math.exp(k.L), Math.exp(k.L)] }, w0 = [...k.w];
    // a leaning frame sees more of the screenshot than a flat one: where that is more than there is, or its near corner goes past the pixels, lean less
    for (let lean = 1; ; lean *= 0.85) { k.w = [...w0]; st1.ang = ["yaw", "pitch", "roll"].map((a) => [0, 1].map(() => ((k[a] ?? 0) * lean * Math.PI) / 180));
    for (let it = 0; it < 30; it++) for (const q of both) { Object.assign(st1, { X: [k.w[0], k.w[0]], Y: [k.w[1], k.w[1]], logz: null }); const o = overhang(st1, 0, q); k.w[0] += o[0] / shots[q].S; k.w[1] += o[1] / shots[q].S; }
      if (lean < 0.02 || both.every((q) => outside(st1, 0, q) < 1 && magnification(st1, 0, q) < 1.22 * shots[q].scale)) { for (const a of ["yaw", "pitch", "roll"]) k[a] = (k[a] ?? 0) * lean; break; } }
    const m = Math.hypot(k.w[0] - w0[0], k.w[1] - w0[1]) * s.S; if (m > 1) nudged.push(`${k.shot} at ${k.t}s by ${m.toFixed(0)}`); }
  // how much the camera should want to be slow at each frame: a bump round every key with a dwell
  const slow = new Float64Array(N); for (const k of keys) if (k.dwell) for (let i = 0; i < N; i++) slow[i] += (k.hold ?? 1) * Math.exp(-0.5 * (((i - k.i) / (k.dwell * fps * 0.5)) ** 2));
  const K3 = jerk * (fps / 60) ** 5;
  const solve = (vals, vw, ident, extra = [], KW = 40) => {
    const R = [];
    for (let i = 0; i < N - 1; i++) R.push([i, [-vw(i), vw(i)], 0, 0.0015 + 0.02 * slow[i] + (i >= settle ? 1e5 : 0)]);
    for (let i = 0; i < N - 2; i++) { const a = vw(i), b = vw(i + 1); R.push([i, [a, -a - b, b], 0, 0.05]); }
    for (let i = 0; i < N - 3; i++) { const a = vw(i), b = vw(i + 1), c = vw(i + 2); R.push([i, [-a, a + 2 * b, -2 * b - c, c], 0, 60 * K3]); }
    keys.forEach((k, n) => R.push([k.i, [ident(k.i)], vals[n] * ident(k.i), k.w8 ?? (k.dwell || k.i >= settle ? KW : KW * 0.02)]));
    return chain(N, R.concat(extra));
  };
  const one = () => 1, U = 900;                                       // zoom and angles are scaled to be comparable with pixels
  const L = solve(keys.map((k) => k.L * U), one, one).map((v) => v / U), z = L.map(Math.exp);
  const ang = ["yaw", "pitch", "roll"].map((n) => solve(keys.map((k) => (k[n] ?? 0) * 20), one, one).map((v) => (v / 20) * (Math.PI / 180)));
  const zm = (i) => Math.sqrt(z[i] * z[Math.min(N - 1, i + 1)]);
  let X, Y; const wall = [new Map(), new Map()];                         // frames held at the edge of their screenshot
  const at = (i) => shots.findIndex((s) => i / fps >= s.from - 1e-6 && i / fps < s.to - 1e-6);
  const state = { W, H, F, N, fps, shots, z, ang, nudged };
  for (let it = 0; it < 40; it++) {
    const rows = wall.map((m) => [...m].map(([i, { to, w }]) => [i, [z[i]], to * z[i], w]));
    X = solve(keys.map((k) => k.w[0]), zm, (i) => z[i], rows[0]); Y = solve(keys.map((k) => k.w[1]), zm, (i) => z[i], rows[1]); Object.assign(state, { X, Y });
    let worst = 0;
    for (let i = 0; i < N; i++) { const k = at(i); if (k < 0) continue; const o = overhang(state, i, k); worst = Math.max(worst, outside(state, i, k));
      for (const d of [0, 1]) { const v = (d ? Y : X)[i], old = wall[d].get(i); if (Math.abs(o[d]) > 0.05) wall[d].set(i, { to: v + o[d] / shots[k].S, w: Math.min(20, (old?.w ?? 0.002) * 2) }); else if (old && old.w > 1e-4) wall[d].set(i, { ...old, w: old.w * 0.8 }); else wall[d].delete(i); } }
    state.worst = worst; if (worst < 0.4) break;
  }
  return state;
}

const mul = (a, b) => { const o = new Array(9); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]; return o; };
export const inv = (m) => { const [a, b, c, d, e, f, g, h, i] = m, A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, D = 1 / (a * A + b * B + c * C); return [A * D, (c * h - b * i) * D, (b * f - c * e) * D, B * D, (a * i - c * g) * D, (c * d - a * f) * D, C * D, (b * g - a * h) * D, (a * e - b * d) * D]; };
export const apply = (m, x, y) => { const w = m[6] * x + m[7] * y + m[8]; return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w]; };
const interp = (a, f) => { const n = a.length - 1, i = Math.max(0, Math.min(n - 1, Math.floor(f))), t = f - i, p = a[Math.max(0, i - 1)], q = a[i], r = a[i + 1], s = a[Math.min(n, i + 2)]; return q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))); };

/** The matrix that draws shot k at (fractional) frame f: the shot's css pixels to output pixels. */
export function matrix(st, f, k) {
  const { W, H, F } = st, { S, O } = st.shots[k], z = Math.exp(interp(st.z.map ? st.logz ??= st.z.map(Math.log) : st.z, f)) / S, cx = (interp(st.X, f) - O[0]) * S, cy = (interp(st.Y, f) - O[1]) * S;
  const [ya, pi, ro] = st.ang.map((a) => interp(a, f)), c = Math.cos, s = Math.sin;
  const Ry = [c(ya), 0, s(ya), 0, 1, 0, -s(ya), 0, c(ya)], Rx = [1, 0, 0, 0, c(pi), -s(pi), 0, s(pi), c(pi)], Rz = [c(ro), -s(ro), 0, s(ro), c(ro), 0, 0, 0, 1], R = mul(Rx, mul(Ry, Rz));
  const row = (a, b, g) => [a * z * g, b * z * g, -(a * cx + b * cy) * z * g], x = row(R[0], R[1], 1), y = row(R[3], R[4], 1), w = row(R[6], R[7], 1 / F); w[2] += 1;
  return [x[0] + (W / 2) * w[0], x[1] + (W / 2) * w[1], x[2] + (W / 2) * w[2], y[0] + (H / 2) * w[0], y[1] + (H / 2) * w[1], y[2] + (H / 2) * w[2], ...w];
}
export const quad = (st, f, k) => { const m = inv(matrix(st, f, k)); return [[0, 0], [st.W, 0], [st.W, st.H], [0, st.H]].map(([x, y]) => apply(m, x, y)); };
/** How far the frame looks past the edge of the screenshot, as the shift (css px) that would fix it. */
export function overhang(st, f, k) {
  const q = quad(st, f, k), [w, h0] = st.shots[k].size, h = st.shots[k].open ? 1e7 : h0;   // the closing view may show the ground, but only below; a phone screen in a wide frame has it on both sides (loose)
  return [[0, w], [1, h]].map(([d, m]) => { if (!d && st.shots[k].loose) return 0; const lo = Math.min(...q.map((p) => p[d])), hi = Math.max(...q.map((p) => p[d])); return lo < 0 && hi > m ? (m - (lo + hi)) / 2 : lo < 0 ? -lo : hi > m ? m - hi : 0; });
}
/** How much of the frame's reach lies outside the screenshot, css px, also where it sticks out on both sides and no shift helps. */
export function outside(st, f, k) {
  const q = quad(st, f, k), s = st.shots[k]; return Math.max(0, ...q.flatMap((p) => [...(s.loose ? [] : [-p[0], p[0] - s.size[0]]), -p[1], ...(s.open ? [] : [p[1] - s.size[1]])]));
}
/** Largest local enlargement of the screenshot in this frame, in output pixels per css pixel. */
export function magnification(st, f, k, within) {
  const m = matrix(st, f, k); let best = 0;
  for (const [x, y] of quad(st, f, k)) { const e = 0.05, a = apply(m, x, y), b = apply(m, x + e, y), c = apply(m, x, y + e), p = (b[0] - a[0]) / e, q = (b[1] - a[1]) / e, r = (c[0] - a[0]) / e, s = (c[1] - a[1]) / e; const t = p * p + q * q + r * r + s * s, d = Math.abs(p * s - q * r); best = Math.max(best, Math.sqrt((t + Math.sqrt(Math.max(0, t * t - 4 * d * d))) / 2)); }
  return best;
}
export const len = (v) => Math.hypot(v[0], v[1]), sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
/** Which shot is on screen at frame f. */
export const shotAt = (st, f) => { const t = f / st.fps + 1e-6, k = st.shots.findIndex((s) => t >= s.from && t < s.to); return k < 0 ? st.shots.length - 1 : k; };
/** Fastest point of the picture at frame f, px per frame: how strongly the cut is carried by motion. */
export const edgeFlow = (st, f, k) => { const m = inv(matrix(st, f, k)), n = matrix(st, f + 1, k); return Math.max(...[[0, 0], [st.W, 0], [st.W, st.H], [0, st.H]].map(([x, y]) => len(sub(apply(n, ...apply(m, x, y)), [x, y])))); };
