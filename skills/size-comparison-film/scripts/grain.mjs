// The grain of bare wood as a picture that repeats: long fibers, slow rings, a few pores. Made in code, one for each tone.
import { encodePng } from "./sketo-lint/png.mjs";
import { parseHex } from "./sketo-lint/color.mjs";
import { dice } from "./kit/soft.mjs";

const SIZE = 512, field = (nx, ny, seed) => { const r = dice(seed), g = Float32Array.from({ length: nx * ny }, () => r()), s = (t) => t * t * (3 - 2 * t); return (u, v) => { const x = (((u % 1) + 1) % 1) * nx, y = (((v % 1) + 1) % 1) * ny, i = Math.floor(x) % nx, j = Math.floor(y) % ny, a = s(x - Math.floor(x)), b = s(y - Math.floor(y)), q = (p, k) => g[((k % ny) * nx) + (p % nx)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; }; };
/** color: the wood's tone. depth: how far the grain darkens it. The fibers run along the picture's width. */
export function grain(color, { depth = 0.2, seed = 1, rings = 7 } = {}) {
  const slow = field(3, 7, seed), bend = field(5, 9, seed + 1), fiber = field(10, 190, seed + 2), fine = field(26, 420, seed + 3), pore = field(40, 256, seed + 4), [r, g, b] = parseHex(color), data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const u = x / SIZE, v = y / SIZE, ring = 0.5 + 0.5 * Math.sin(2 * Math.PI * (rings * v + 1.5 * (slow(u, v) - 0.5) + 0.35 * (bend(u, v) - 0.5))), p = pore(u, v) > 0.83 ? (pore(u, v) - 0.83) * 3 : 0, k = 1 - depth * (0.5 * ring ** 2.2 + 0.38 * fiber(u, v) + 0.24 * fine(u, v) + p * 0.7) + depth * 0.42, o = (y * SIZE + x) * 4;
    data[o] = Math.max(0, Math.min(255, r * k)); data[o + 1] = Math.max(0, Math.min(255, g * (k - (1 - k) * 0.12))); data[o + 2] = Math.max(0, Math.min(255, b * (k - (1 - k) * 0.3))); data[o + 3] = 255;
  }
  return encodePng({ width: SIZE, height: SIZE, data });
}
/** Pressed wool: thousands of short bent fibers lying over each other. Light and dark are high and low. */
export function wool({ seed = 5, fibers = 9000 } = {}) {
  const r = dice(seed), h = new Float32Array(SIZE * SIZE).fill(0.42), soft = field(18, 18, seed + 1), put = (x, y, v) => { const i = ((Math.floor(y) % SIZE) + SIZE) % SIZE, j = ((Math.floor(x) % SIZE) + SIZE) % SIZE; h[i * SIZE + j] += (v - h[i * SIZE + j]) * 0.6; };
  for (let k = 0; k < fibers; k++) { let x = r() * SIZE, y = r() * SIZE, a = r() * 6.283; const bend = (r() - 0.5) * 0.16, long = 14 + r() * 42, v = 0.2 + 0.75 * r(); for (let i = 0; i < long; i++) { put(x, y, v); put(x + 0.8, y + 0.4, v * 0.92); x += Math.cos(a); y += Math.sin(a); a += bend + (r() - 0.5) * 0.12; } }
  const data = new Uint8Array(SIZE * SIZE * 4); for (let i = 0; i < SIZE * SIZE; i++) { const v = Math.max(0, Math.min(1, h[i] * 0.8 + 0.2 * soft((i % SIZE) / SIZE, Math.floor(i / SIZE) / SIZE))) * 255; data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v; data[i * 4 + 3] = 255; } return encodePng({ width: SIZE, height: SIZE, data });
}
/** Where each point of a mesh lies on the picture: seen a little from the side, so that the sides of a board get their grain too. along: the way the fibers run. */
export function laid(verts, { along = "z", size = 1, shift = 0 } = {}) { const uv = new Float32Array((verts.length / 3) * 2); for (let i = 0, k = 0; i < verts.length; i += 3, k += 2) { const x = verts[i], y = verts[i + 1], z = verts[i + 2]; if (along === "z") { uv[k] = (z + y * 0.23) / size + shift; uv[k + 1] = (x + y * 0.61) / size + shift * 1.7; } else { uv[k] = (x + y * 0.23) / size + shift; uv[k + 1] = (z + y * 0.61) / size + shift * 1.7; } } return uv; }
