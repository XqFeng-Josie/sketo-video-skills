// Reads the finished film, not the plan. Across every cut it follows the matched thing from picture to
// picture and measures how far it lands from where even motion would put it.
import { apply, inv, matrix } from "./camera.mjs";
import { filmFrames, ncc } from "./image.mjs";

const N = 72, M = 48;
const read = (im, x, y) => { const i = Math.floor(x), j = Math.floor(y); if (i < 0 || j < 0 || i >= im.w - 1 || j >= im.h - 1) return NaN; const a = x - i, b = y - j, o = j * im.w + i, d = im.d; return (d[o] * (1 - a) + d[o + 1] * a) * (1 - b) + (d[o + im.w] * (1 - a) + d[o + im.w + 1] * a) * b; };
const soft = (im) => { const { w, h, d } = im, o = new Float32Array(w * h); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; o[i] = (d[i - w - 1] + 2 * d[i - w] + d[i - w + 1] + 2 * d[i - 1] + 4 * d[i] + 2 * d[i + 1] + d[i + w - 1] + 2 * d[i + w] + d[i + w + 1]) / 16; } return { w, h, d: o }; };

/** Where points p (frame a) really are in frame b, relative to the plan's q: [dx, dy, likeness]. */
export function drift(a, b, p, q, reach = 14) {
  const t = Float32Array.from(p, (v) => read(a, ...v)); if (t.some(Number.isNaN)) return null;
  const val = (dx, dy) => { const s = Float32Array.from(q, (v) => read(b, v[0] + dx, v[1] + dy)); return s.some(Number.isNaN) ? -1 : ncc(t, s); };
  let x = 0, y = 0, v = val(0, 0); for (let j = -reach; j <= reach; j += 2) for (let i = -reach; i <= reach; i += 2) { const w = val(i, j); if (w > v) { v = w; x = i; y = j; } }
  for (let s = 1; s > 0.02; s /= 2) for (let go = true; go; ) { go = false; for (const [i, j] of [[s, 0], [-s, 0], [0, s], [0, -s]]) { const w = val(x + i, y + j); if (w > v + 1e-7) { v = w; x += i; y += j; go = true; } } }
  return [x, y, v];
}

/** One line per cut: {cut, t, stepPx, same, ok}. `step` compares the cut with the pictures either side. */
export function measureCuts(file, st, H = st.H) {
  return st.shots.slice(1).map((s, i) => {
    const k = i + 1, c = Math.round(s.from * st.fps), f = filmFrames(file, c - 3, 6, st.fps, st.W, H).map(soft); if (f.length < 6) throw new Error(`the film has no pictures at ${s.from} s`);
    const at = (n, r) => { const [q, R] = n < c ? [k - 1, s.match.from] : [k, s.match.to]; return apply(matrix(st, n, q), R[0] + r[0] * R[2], R[1] + r[1] * R[3]); };
    // the part of the region that is on screen in all six pictures
    const ok = (u, v) => { for (let n = c - 3; n < c + 3; n++) { const p = at(n, [u, v]); if (p[0] < 20 || p[1] < 20 || p[0] > st.W - 20 || p[1] > st.H - 20) return false; } return true; };
    let u0 = 1, u1 = 0, v0 = 1, v1 = 0; for (let j = 0; j <= 40; j++) for (let q = 0; q <= 40; q++) if (ok(q / 40, j / 40)) { u0 = Math.min(u0, q / 40); u1 = Math.max(u1, q / 40); v0 = Math.min(v0, j / 40); v1 = Math.max(v1, j / 40); }
    const name = { cut: `${st.shots[k - 1].id} > ${s.id}`, t: s.from }; if (u1 - u0 < 0.05 || v1 - v0 < 0.05) return { ...name, stepPx: null, same: 0, ok: null };
    const inset = (a, b) => [a + (b - a) * 0.04, b - (b - a) * 0.04], [U0, U1] = inset(u0, u1), [V0, V1] = inset(v0, v1), grid = []; for (let j = 0; j < M; j++) for (let q = 0; q < N; q++) grid.push([U0 + ((q + 0.5) / N) * (U1 - U0), V0 + ((j + 0.5) / M) * (V1 - V0)]);
    const d = [0, 1, 2, 3, 4].map((n) => drift(f[n], f[n + 1], grid.map((g) => at(c - 3 + n, g)), grid.map((g) => at(c - 2 + n, g)))); if (d.some((v) => !v)) return { ...name, stepPx: null, same: 0, ok: null };
    const stepPx = +Math.hypot(d[2][0] - (d[1][0] + d[3][0]) / 2, d[2][1] - (d[1][1] + d[3][1]) / 2).toFixed(2), same = +d[2][2].toFixed(2);
    return { ...name, stepPx, same, ok: same < 0.35 ? null : stepPx <= 1 };
  });
}
export { inv };
