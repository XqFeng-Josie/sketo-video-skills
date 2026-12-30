// A picture of the user's as a thing: printed on thick board, sawn out along its outline when the picture has a clear ground, on a small foot.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import { Mesh, area, board, ears } from "./kit/hard.mjs";
import { readLogo, stamp } from "./logo.mjs";
import { decodePng, encodePng } from "./sketo-lint/png.mjs";

const MOST = 1600, LEAST = 500;
function pixels(file) {
  if (extname(file).toLowerCase() === ".png") { const p = decodePng(readFileSync(file)); if (Math.max(p.width, p.height) <= MOST) return p; }
  const png = execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-vf", `scale='min(iw,${MOST})':'min(ih,${MOST})':force_original_aspect_ratio=decrease,format=rgba`, "-frames:v", "1", "-f", "image2pipe", "-c:v", "png", "-"], { maxBuffer: 1 << 28 }); return decodePng(png);
}
/** The outline of a cut-out picture: a few pixels outside of it, smooth enough to saw. Points in pixels, y down. */
export function trace(mask, w, h) {
  const at = (x, y) => x >= 0 && y >= 0 && x < w && y < h && mask[y * w + x] > 0; let best = null; const seen = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (!at(x, y) || at(x - 1, y) || seen[y * w + x]) continue; // walk round the pixels with the shape on the left hand
    const ring = []; let cx = x, cy = y, dx = 0, dy = 1; for (let n = 0; n < w * h * 4; n++) { ring.push([cx, cy]); if (dy === 1) seen[Math.min(h - 1, cy) * w + Math.min(w - 1, cx)] = 1; const [lx, ly] = [dy, -dx], inFront = (px, py) => at(cx + (px + (lx || 0) - 1) / 2 + 0, cy + (py + (ly || 0) - 1) / 2); const l = inFront(dx, dy), r = at(cx + (dx - lx - 1) / 2, cy + (dy - ly - 1) / 2); if (!l) [dx, dy] = [dy, -dx]; else if (r) [dx, dy] = [-dy, dx]; cx += dx; cy += dy; if (cx === x && cy === y) break; }
    const a = Math.abs(area(ring)); if (!best || a > best.a) best = { a, ring }; }
  return best?.ring ?? null;
}
const soften = (ring, steps, keep) => { let r = ring.filter((_, i) => i % Math.max(1, Math.floor(ring.length / 700)) === 0); for (let k = 0; k < steps; k++) r = r.map((p, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length]; return [(a[0] + p[0] * 2 + b[0]) / 4, (a[1] + p[1] * 2 + b[1]) / 4]; }); const out = []; for (const p of r) if (!out.length || Math.hypot(p[0] - out.at(-1)[0], p[1] - out.at(-1)[1]) > keep) out.push(p); return out; };

/** parts for make(): the picture's own height is 1. */
export function printed(file) {
  const name = basename(file); if (extname(file).toLowerCase() === ".svg") { const logo = readLogo(file), w = (logo.box[2] - logo.box[0]) / (logo.box[3] - logo.box[1]); return { parts: [{ paint: "white", sawn: [{ outline: { round: [w * 1.18 + 0.06, 1.24, 0.09], at: [0, 0.62] }, thick: 0.07, round: 0.012 }] }, ...stamp(logo, { at: [0, 0, 0.62], width: w, height: 1, thick: 0.02 }).map((raw) => ({ raw })), foot(w * 1.18)] }; }
  const p = pixels(file), { width: w, height: h, data } = p; if (Math.max(w, h) < LEAST) throw new Error(`the picture is only ${w} × ${h} pixels. On a wall this large it needs ${LEAST * 2} or more on its longer side`);
  let clear = 0; for (let i = 3; i < data.length; i += 4) if (data[i] < 40) clear++; const cut = clear / (w * h) > 0.02, rgb = new Uint8Array(w * h * 4); for (let i = 0; i < w * h * 4; i += 4) { const a = data[i + 3] / 255; for (let k = 0; k < 3; k++) rgb[i + k] = data[i + k] * a + 255 * (1 - a); rgb[i + 3] = 255; }
  let ring; if (cut) { const s = Math.max(1, Math.ceil(Math.max(w, h) / 420)), pad = 7, W = Math.ceil(w / s) + pad * 2, H = Math.ceil(h / s) + pad * 2, mask = new Uint8Array(W * H); let low = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > 90) { const cx = Math.floor(x / s) + pad, cy = Math.floor(y / s) + pad; low = Math.max(low, cy); mask[cy * W + cx] = 1; }
      const wide = new Uint8Array(W * H), R = 4; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (mask[y * W + x]) for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) if (i * i + j * j <= R * R + 1 && y + j >= 0 && y + j <= low && x + i >= 0 && x + i < W) wide[(y + j) * W + x + i] = 1; ring = soften(trace(wide, W, H), 3, 1.1).map(([x, y]) => [(x - pad) * s, (y - pad) * s]); }
  else { const r = Math.min(w, h) * 0.02; ring = [[0, 0], [w, 0], [w, h], [0, h]].flatMap(([x, y], i) => { const q = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i]; return Array.from({ length: 5 }, (_, k) => { const a = ((180 + i * 90 + k * 22.5) * Math.PI) / 180; return [x + q[0] * r + Math.cos(a) * r, y + q[1] * r + Math.sin(a) * r]; }); }); }
  const xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]), y1 = Math.max(...ys), k = 1 / (y1 - Math.min(...ys)), cx = (Math.min(...xs) + Math.max(...xs)) / 2, wide = (Math.max(...xs) - Math.min(...xs)) * k; let line = ring.map(([x, y]) => [(x - cx) * k, (y1 - y) * k]); if (area(line) < 0) line.reverse();
  const thick = 0.05, m = new Mesh(); board(m, line, [], thick, 0.006); const front = new Mesh(), face = line.map(([x, z]) => { const c = [0, 0.5], d = Math.hypot(x - c[0], z - c[1]) || 1; return [x - ((x - c[0]) / d) * 0.004, z - ((z - c[1]) / d) * 0.004]; }); face.forEach(([x, z]) => front.point([x, -0.0012, z])); const t = ears(face); for (let i = 0; i < t.length; i += 3) front.tri(t[i], t[i + 1], t[i + 2]);
  const uv = Float32Array.from(face.flatMap(([x, z]) => [(x / k + cx) / w, 1 - (y1 - z / k) / h])), done = front.done; if (!uv.every(Number.isFinite)) throw new Error("the picture's outline can't be cut");
  return { parts: [{ raw: { paint: "white", ...m.done } }, { raw: { ...done, smooth: false, uv, image: { name: `print-${name.replace(/[^\w.-]/g, "_")}.png`, data: encodePng({ width: w, height: h, data: rgb }) } } }, foot(wide)] };
}
/** A foot in front of the board and one behind it: the picture itself still stands on the floor. */
const foot = (w) => ({ paint: "wood", sawn: [-1, 1].map((s) => ({ outline: { round: [Math.min(0.5, Math.max(0.14, w * 0.5)), 0.045, 0.012], at: [0, 0.0225] }, thick: 0.05, at: [0, s < 0 ? -0.052 : 0.052, 0], round: 0.01 })) });
