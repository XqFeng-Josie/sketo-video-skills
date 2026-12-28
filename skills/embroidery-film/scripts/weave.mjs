// The surfaces, woven, felted, planed and painted in code: each gives a color picture and a height picture that repeat without a seam.
import { encodePng } from "./sketo-lint/png.mjs";
import { TAU, clamp, lerp, rng } from "./geo.mjs";

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), toHex = (c) => `#${c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("")}`;
export const mixHex = (a, b, k) => toHex(hex(a).map((v, i) => lerp(v, hex(b)[i], k)));
const paint = (n, fn) => { const data = new Uint8Array(n * n * 4); for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k += 4) { const c = fn(i, j); data[k] = clamp(c[0], 0, 255); data[k + 1] = clamp(c[1], 0, 255); data[k + 2] = clamp(c[2], 0, 255); data[k + 3] = 255; } return encodePng({ width: n, height: n, data }); };
const grey = (n, a) => paint(n, (i, j) => { const v = a[j * n + i] * 255; return [v, v, v]; });
/** Soft noise that repeats: values on a grid, smoothed between. */
function cloudy(ch, cells) { const g = Float32Array.from({ length: cells * cells }, () => ch()), s = (t) => t * t * (3 - 2 * t); return (u, v) => { const x = (((u % 1) + 1) % 1) * cells, y = (((v % 1) + 1) % 1) * cells, i = Math.floor(x), j = Math.floor(y), a = s(x - i), b = s(y - j), G = (p, q) => g[(q % cells) * cells + (p % cells)]; return lerp(lerp(G(i, j), G(i + 1, j), a), lerp(G(i, j + 1), G(i + 1, j + 1), a), b); }; }

/** Threads over and under. over(i, j) says which one lies on top; warp and weft say what color each thread has. */
function woven(ch, { n = 2048, k, over, warp, weft, slub = 0.2, shade = 0.24, tint = 0.05, flat = 2.6, fuzz = 0.07 }) {
  const cell = n / k, line = () => Array.from({ length: 24 }, () => ch.of(1 - slub, 1 + slub * 0.35)), A = Array.from({ length: k }, line), B = Array.from({ length: k }, line), ta = Array.from({ length: k }, () => ch.of(1 - tint, 1 + tint)), tb = Array.from({ length: k }, () => ch.of(1 - tint, 1 + tint));
  const fiber = Float32Array.from({ length: 4096 }, () => ch.of(-1, 1)), hair = (id, across, along) => { const a = (id * 37 + Math.floor(across * 9)) * 61, t = along * 3.5, i = Math.floor(t), f = t - i; return lerp(fiber[(a + i) & 4095], fiber[(a + i + 1) & 4095], f); };
  const thick = (l, t) => { const x = t * 24, i = Math.floor(x) % 24, f = x - Math.floor(x); return lerp(l[i], l[(i + 1) % 24], f * f * (3 - 2 * f)); }, height = new Float32Array(n * n), color = new Float32Array(n * n * 3);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / cell, v = y / cell, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, wa = thick(A[i], y / n), wb = thick(B[j], x / n), pa = clamp(1 - Math.abs(((fu - 0.5) * 2) / wa) ** flat), pb = clamp(1 - Math.abs(((fv - 0.5) * 2) / wb) ** flat), up = over(i, j);
    const ha = pa * (up ? 0.42 + 0.58 * Math.sin(Math.PI * fv) : 0.34), hb = pb * (up ? 0.34 : 0.42 + 0.58 * Math.sin(Math.PI * fu)), top = ha >= hb, fib = top ? hair(i, fu, v) : hair(j + 500, fv, u), h = Math.max(ha, hb) * (1 + 0.09 * fib), c = top ? warp(i, j) : weft(j, i), q = (1 - shade + shade * h ** 0.7) * (top ? ta[i] : tb[j]) * (h < 0.05 ? 0.8 : 1) * (1 + fuzz * fib), p = (y * n + x) * 3; height[y * n + x] = h; color[p] = c[0] * q; color[p + 1] = c[1] * q; color[p + 2] = c[2] * q;
  }
  return { n, height: grey(n, height), color: paint(n, (x, y) => { const p = (y * n + x) * 3; return [color[p], color[p + 1], color[p + 2]]; }) };
}

const PLAIN = (i, j) => (i + j) % 2 === 0;
/** kind, colors -> { color, height, tile (units a picture covers), rough, sheen, strength, distance } */
export function cloth({ weave, color, second }, seed = 1) {
  const ch = rng(`${weave}${seed}`), a = hex(color), b = hex(second ?? color);
  if (weave === "linen") return { ...woven(ch, { k: 132, over: PLAIN, warp: () => a, weft: () => b, slub: 0.34, shade: 0.26, tint: 0.085 }), tile: 3, rough: 0.92, sheen: 0.12, strength: 0.55, distance: 0.0085 };
  if (weave === "cotton") return { ...woven(ch, { k: 96, over: PLAIN, warp: () => a, weft: () => b, slub: 0.1, shade: 0.2, tint: 0.03 }), tile: 3, rough: 0.9, sheen: 0.1, strength: 0.5, distance: 0.011 };
  if (weave === "canvas") return { ...woven(ch, { k: 78, over: PLAIN, warp: () => a, weft: () => b, slub: 0.16, shade: 0.27, tint: 0.05 }), tile: 3, rough: 0.92, sheen: 0.08, strength: 0.6, distance: 0.014 };
  if (weave === "gingham") { const on = (i) => Math.floor(i / 16) % 2 === 0; return { ...woven(ch, { k: 96, over: PLAIN, warp: (i) => (on(i) ? a : b), weft: (j) => (on(j) ? a : b), slub: 0.08, shade: 0.18, tint: 0.025 }), tile: 3.3, rough: 0.9, sheen: 0.1, strength: 0.5, distance: 0.011 }; }
  if (weave === "twill") { const fade = cloudy(ch, 9); return { ...woven(ch, { k: 96, over: (i, j) => (((i - j) % 4) + 4) % 4 !== 0, warp: (i, j) => { const f = 0.82 + 0.36 * fade(i / 96, j / 96); return a.map((v) => v * f); }, weft: () => b, slub: 0.22, shade: 0.34, tint: 0.14 }), tile: 2.6, rough: 0.9, sheen: 0.08, strength: 0.7, distance: 0.015 }; }
  const n = 1024, h = new Float32Array(n * n), c = new Float32Array(n * n).fill(1);
  if (weave === "felt") { // short fibers lying every way
    for (let f = 0; f < 26000; f++) { let x = ch() * n, y = ch() * n, t = ch() * TAU; const v = ch.of(0.35, 1), q = ch.of(-0.05, 0.05), L = ch.of(14, 60), tone = ch.of(0.86, 1.16); for (let s = 0; s < L; s++) { x += Math.cos(t); y += Math.sin(t); t += q; const p = ((Math.floor(y) % n + n) % n) * n + ((Math.floor(x) % n + n) % n), e = Math.sin((Math.PI * s) / L) * v; if (e > h[p] * 0.75) { h[p] = lerp(h[p], e, 0.75); c[p] = lerp(c[p], tone, 0.6); } } }
    const wide = cloudy(ch, 7); return { n, height: grey(n, h), color: paint(n, (x, y) => { const p = y * n + x, q = c[p] * (0.86 + 0.16 * h[p]) * (0.95 + 0.1 * wide(x / n, y / n)); return a.map((v) => v * q); }), tile: 3.2, rough: 1, sheen: 0.35, strength: 0.6, distance: 0.02 };
  }
  if (weave === "velvet") { const w1 = cloudy(ch, 6), w2 = cloudy(ch, 13); for (let p = 0; p < n * n; p++) h[p] = ch(); return { n, height: grey(n, h), color: paint(n, (x, y) => { const u = x / n, v = y / n, i = u + 0.09 * w1(v + 0.31, u), j = v + 0.09 * w1(u, v + 0.67), q = 0.86 + 0.13 * w1(i, j) + 0.07 * w2(i, j) + 0.1 * h[y * n + x]; /* bent, or the grid of the noise shows */ return a.map((v) => v * q); }), tile: 4, rough: 0.95, sheen: 1, sheenRough: 0.35, strength: 0.35, distance: 0.012 }; }
  throw new Error(`"${weave}" is not a cloth. There are: linen, cotton, canvas, gingham, twill, felt, velvet`);
}

/** Boards, painted or bare. */
export function wood(color, { seed = 1, boards = 3, tile = 9, painted = false } = {}) {
  const n = 1024, ch = rng(`wood${seed}`), a = hex(color), big = cloudy(ch, 5), fine = cloudy(ch, 64), B = Array.from({ length: boards }, () => ({ o: ch() * 9, t: ch.of(0.94, 1.06), s: ch.of(0.8, 1.3) })), h = new Float32Array(n * n), col = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = (y / n) * boards, b = Math.floor(v), f = v - b, q = B[b], wob = big(x / n, y / n + q.o) * 2.2 + big((x / n) * 2, y / n) * 0.5, ring = 0.5 + 0.5 * Math.sin((f * 9 * q.s + wob) * TAU), grain = fine(x / n, (y / n) * 6 + q.o) /* whole turns only, or the board shows a joint where it repeats */, seam = Math.min(1, Math.min(f, 1 - f) * (n / boards) / 3.2), k = y * n + x; h[k] = (0.7 + 0.18 * grain + 0.12 * ring) * (0.2 + 0.8 * seam); col[k] = q.t * (painted ? 0.965 + 0.03 * grain + 0.02 * ring : 0.84 + 0.13 * ring + 0.1 * grain) * (0.55 + 0.45 * seam); }
  return { n, height: grey(n, h), color: paint(n, (x, y) => a.map((v, i) => v * col[y * n + x] * (painted ? 1 : [1, 0.99, 0.97][i]))), tile, rough: painted ? 0.55 : 0.6, sheen: 0, strength: 0.5, distance: 0.03 };
}
/** Planed wood with a fine grain, running left to right: streaks, a slow change of tone from year to year, and open pores. */
export function grain(color, seed = 1) {
  const n = 1024, ch = rng(`grain${seed}`), a = hex(color), s = (t) => t * t * (3 - 2 * t), streak = (cu, cv) => { const g = Float32Array.from({ length: cu * cv }, () => ch()); return (u, v) => { const x = (((u % 1) + 1) % 1) * cu, y = (((v % 1) + 1) % 1) * cv, i = Math.floor(x), j = Math.floor(y), p = s(x - i), q = s(y - j), G = (k, l) => g[(l % cv) * cu + (k % cu)]; return lerp(lerp(G(i, j), G(i + 1, j), p), lerp(G(i, j + 1), G(i + 1, j + 1), p), q); }; };
  const bend = streak(3, 2), year = streak(2, 19), line = streak(4, 90), hair = streak(9, 260), pore = streak(40, 340), h = new Float32Array(n * n), col = new Float32Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n + 0.045 * bend(u, y / n), k = y * n + x, open = clamp((pore(u, v) - 0.8) / 0.12), l = line(u, v), f = hair(u, v); h[k] = clamp(0.62 + 0.14 * l + 0.2 * f - 0.4 * open); col[k] = 0.8 + 0.12 * year(u, v) + 0.1 * l + 0.09 * f - 0.17 * open; }
  return { n, height: grey(n, h), color: paint(n, (x, y) => a.map((v, i) => v * col[y * n + x] * [1.02, 1, 0.97][i])), rough: 0.55, sheen: 0, strength: 0.35, distance: 0.012 };
}
/** A painted wall: a hint of the brush and the roller. */
export function plaster(color, seed = 1) { const n = 1024, ch = rng(`wall${seed}`), a = hex(color), w = [5, 13, 37, 111].map((c) => cloudy(ch, c)), h = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) h[y * n + x] = 0.4 * w[0](x / n, y / n) + 0.2 * w[1](x / n, y / n) + 0.22 * w[2](x / n, y / n) + 0.18 * w[3](x / n, y / n); return { n, height: grey(n, h), color: paint(n, (x, y) => { const q = 0.965 + 0.06 * h[y * n + x]; return a.map((v) => v * q); }), tile: 7, rough: 0.9, sheen: 0, strength: 0.4, distance: 0.03 }; }
/** Two plies twisted together, seen along the thread. The picture covers one turn; fibers run along each ply. */
export function twist(seed = 1) { const w = 256, hgt = 128, ch = rng(`twist${seed}`), f = Array.from({ length: 40 }, () => ch.of(0.8, 1)), data = new Uint8Array(w * hgt * 4); for (let y = 0; y < hgt; y++) for (let x = 0; x < w; x++) { const t = ((x / w + y / hgt) * 2) % 1, ply = Math.sin(Math.PI * t) ** 0.55, k = f[Math.floor(((x / w) * 0.25 + y / hgt + 1) * 40) % 40], v = clamp(ply * (0.86 + 0.14 * k)) * 255, p = (y * w + x) * 4; data[p] = data[p + 1] = data[p + 2] = v; data[p + 3] = 255; } return encodePng({ width: w, height: hgt, data }); }
