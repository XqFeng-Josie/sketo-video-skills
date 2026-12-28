// A land that isn't anywhere: peaks, ridges, lakes and a shore from a short list, worn by water until they look grown.
// Uplift against river erosion (the stream power law, solved downstream to upstream), as in models of real mountain ranges.
import { Grid, blur, chance, clamp, ease, lerp, noise, resize } from "./grid.mjs";
import { guess } from "./words.mjs";

const isNum = (v) => typeof v === "number" && Number.isFinite(v), spot = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => isNum(v) && v >= 0 && v <= 100);
const KEYS = ["seed", "shore", "peaks", "ridges", "lakes", "names", "width", "rough", "reach"], PEAK = ["name", "at", "height", "wide"], LAKE = ["name", "at", "wide"], NAME = ["name", "at", "kind"];

/** Lets rivers cut into rising ground. up: how fast each point rises; dry: 1 on land, 0 where the sea holds it at 0. */
export function erode(up, dry, { from = null, steps = 90, seed = 1, k = 0.9, m = 0.48, soft = 0.12 } = {}) {
  const { w, h } = up, N = w * h, z = new Float32Array(N), r = chance(seed), to = new Int32Array(N), dist = new Float32Array(N), area = new Float32Array(N), order = new Int32Array(N), first = new Int32Array(N + 1), kids = new Int32Array(N), hard = new Float32Array(N), n = noise(seed + 9);
  for (let i = 0; i < N; i++) { const x = ((i % w) / w) * 460, y = (Math.floor(i / w) / w) * 460; z[i] = dry.d[i] > 0.5 ? (from ? Math.max(0.001, from.d[i]) : 0.02 + r() * 0.05 + 0.15 * up.d[i]) : 0; hard[i] = k * (1 + 0.5 * n(x / 40, y / 40, 3)); }
  const di = [-1, 0, 1, -1, 1, -1, 0, 1], dj = [-1, -1, -1, 0, 0, 1, 1, 1], dl = [Math.SQRT2, 1, Math.SQRT2, 1, 1, Math.SQRT2, 1, Math.SQRT2];
  for (let s = 0; s < steps; s++) {
    first.fill(0);
    for (let j = 0, q = 0; j < h; j++) for (let i = 0; i < w; i++, q++) { to[q] = q; dist[q] = 1; if (dry.d[q] <= 0.5 || !i || !j || i === w - 1 || j === h - 1) continue; let best = 0; for (let e = 0; e < 8; e++) { const p = q + dj[e] * w + di[e], f = (z[q] - z[p]) / dl[e]; if (f > best) { best = f; to[q] = p; dist[q] = dl[e]; } } }
    for (let q = 0; q < N; q++) if (to[q] !== q) first[to[q] + 1]++; for (let q = 0; q < N; q++) first[q + 1] += first[q]; const fill = first.slice(); for (let q = 0; q < N; q++) if (to[q] !== q) kids[fill[to[q]]++] = q;
    let c = 0; for (let q = 0; q < N; q++) if (to[q] === q) { let top = c; order[c++] = q; while (top < c) { const p = order[top++]; for (let e = first[p]; e < first[p + 1]; e++) order[c++] = kids[e]; } } // the sea and the hollows first, then up every branch
    area.fill(1); for (let a = N - 1; a >= 0; a--) { const q = order[a]; if (to[q] !== q) area[to[q]] += area[q]; }
    for (let a = 0; a < N; a++) { const q = order[a]; if (dry.d[q] <= 0.5) { z[q] = 0; continue; } if (to[q] === q) { z[q] += up.d[q]; continue; } const f = (hard[q] * area[q] ** m) / dist[q]; z[q] = (z[q] + up.d[q] + f * z[to[q]]) / (1 + f); }
    if (soft) { const o = z.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const q = j * w + i; if (dry.d[q] > 0.5) z[q] = o[q] + soft * ((o[q - 1] + o[q + 1] + o[q - w] + o[q + w]) / 4 - o[q]); } }
  }
  return new Grid(w, h, z);
}

const grown = new Map();
/** Growing a land takes a while, and the build looks at it more than once. */
export function imagine(I, points, shape) { const k = JSON.stringify([I, points, +shape.toFixed(4)]); if (!grown.has(k)) grown.set(k, grow(I, points, shape)); return grown.get(k); }
function grow(I, points, shape) {
  const errors = [], no = (m) => errors.push(`land.imagined: ${m}`); for (const k of Object.keys(I)) if (!KEYS.includes(k)) no(`"${k}" is not a setting.${guess(k, KEYS)}`);
  const peaks = I.peaks ?? [], lakes = I.lakes ?? [], ridges = I.ridges ?? [], words = I.names ?? []; if (!peaks.length) no("give it at least one peak: { \"name\": …, \"at\": [across, down], \"height\": metres }");
  for (const [list, keys, what] of [[peaks, PEAK, "peak"], [lakes, LAKE, "lake"], [words, NAME, "name"]]) list.forEach((p, i) => { if (!spot(p.at)) no(`${what} ${i + 1} needs "at": [across, down], both from 0 to 100`); for (const k of Object.keys(p)) if (!keys.includes(k)) no(`${what} ${i + 1}: "${k}" is not a setting.${guess(k, keys)}`); });
  peaks.forEach((p, i) => { if (!(isNum(p.height) && p.height > 50 && p.height < 9000)) no(`peak ${i + 1} needs a "height" from 50 to 9000 metres`); }); ridges.forEach((l, i) => { if (!Array.isArray(l) || l.length < 2 || !l.every(spot)) no(`ridge ${i + 1} is a list of places, [across, down] each`); }); if (I.shore != null && I.shore !== "none" && I.shore !== "island" && !(Array.isArray(I.shore) && I.shore.length > 4 && I.shore.every(spot))) no("\"shore\" is \"island\", \"none\" (no sea), or a ring of five or more places"); if (errors.length) return { errors };
  const seed = I.seed ?? 1, w = 240, h = Math.round(w / shape), n = noise(seed), n2 = noise(seed + 3), top = Math.max(...peaks.map((p) => p.height));
  // everything below counts in shares of the width: x from 0 to 1, y from 0 to 1 / shape
  const put = ([a, b]) => [a / 100, b / 100 / shape], lines = ridges.map((l) => l.map(put)), P = peaks.map((p) => { const [x, y] = put(p.at); return { x, y, h: p.height / top, r: (p.wide ?? 1) * 0.105 }; });
  for (const [i, p] of P.entries()) { const next = P.map((q, k) => [Math.hypot(q.x - p.x, q.y - p.y), k]).filter(([, k]) => k !== i).sort((a, b) => a[0] - b[0])[0]; if (next && next[0] < 0.42) lines.push([[p.x, p.y], [P[next[1]].x, P[next[1]].y]]); } // neighbours share a ridge, as they do in a range
  const toLine = (x, y) => { let d = 9; for (const l of lines) for (let k = 1; k < l.length; k++) { const [ax, ay] = l[k - 1], [bx, by] = l[k], t = clamp(((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)); d = Math.min(d, Math.hypot(x - lerp(ax, bx, t), y - lerp(ay, by, t))); } return d; };
  const ring = Array.isArray(I.shore) && I.shore.map(put), within = (x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) if (ring[i][1] > y !== ring[j][1] > y && x < ((ring[j][0] - ring[i][0]) * (y - ring[i][1])) / (ring[j][1] - ring[i][1]) + ring[i][0]) c = !c; return c; };
  const wob = (x, y, a, s) => [x + a * n(x / s, y / s, 5, 0.55), y + a * n(x / s + 40, y / s + 11, 5, 0.55)], island = (I.shore ?? "island") === "island", L2 = lakes.map((l) => { const [x, y] = put(l.at); return { x, y, r: (l.wide ?? 1) * 0.02 }; });
  const lift = (x0, y0) => { const [x, y] = wob(x0, y0, 0.05, 0.16); let s = 0.045; for (const p of P) s += p.h * Math.exp(-((x - p.x) ** 2 + (y - p.y) ** 2) / (2 * (p.r * 0.55) ** 2)); if (lines.length) s += 0.42 * Math.exp(-((toLine(x, y) / 0.05) ** 2)); s *= 0.8 + 0.5 * n2(x0 / 0.075, y0 / 0.075, 3); for (const l of L2) s *= ease((Math.hypot(x0 - l.x, y0 - l.y) / l.r - 0.7) / 2); return Math.max(0.004, s); };
  const land = (x0, y0) => { const [x, y] = wob(x0, y0, 0.085, 0.13); if (ring) return within(...wob(x0, y0, 0.03, 0.08)) ? 1 : 0; const edge = Math.min(x0, 1 - x0, y0, 1 / shape - y0); if (!island) return edge > 0.002 ? 1 : 0; let s = 0; for (const p of P) s += Math.exp(-((x - p.x) ** 2 + (y - p.y) ** 2) / (2 * (p.r * 0.98 * (I.reach ?? 1)) ** 2)); if (lines.length) s += 0.55 * Math.exp(-((toLine(x, y) / (0.1 * (I.reach ?? 1))) ** 2)); return s * ease(edge / 0.06) > 0.36 ? 1 : 0; };
  let z = null, dry = null; // first the large valleys on a coarse net, then finer and finer ones inside them
  for (const [k, [W, steps]] of [[w, 260], [w * 2, 70], [w * 4, 14]].entries()) { const H = Math.round(W / shape), up = Grid.from(W, H, (i, j) => lift(i / (W - 1), j / (W - 1)) / 2 ** k); dry = Grid.from(W, H, (i, j) => land(i / (W - 1), j / (W - 1))); z = erode(up, dry, { from: z && resize(z, W, H), seed, steps, soft: 0.16 / (I.rough ?? 1) }); }
  z = blur(z, (0.0055 * z.w) / (I.rough ?? 1)); if (dry) z = z.map((v, k) => (dry.d[k] > 0.5 ? v : 0)); // rain rounds what the rivers cut: without it the slopes are five times as steep as real ones
  // each peak gets the height it was given: the land around it is scaled, less the further away
  const N = z.w - 1, at = (p) => { let m = 0, bx = p.x * N, by = p.y * N; const r = 0.03 * N; for (let j = Math.floor(p.y * N - r); j <= p.y * N + r; j++) for (let i = Math.floor(p.x * N - r); i <= p.x * N + r; i++) if (i >= 0 && j >= 0 && i < z.w && j < z.h && z.d[j * z.w + i] > m) { m = z.d[j * z.w + i]; bx = i; by = j; } return { m, x: bx, y: by }; };
  const tops = P.map((p) => ({ ...p, ...at(p) })), all = Math.max(...tops.map((t) => t.m), 1e-6); z = Grid.from(z.w, z.h, (i, j) => { let a = 1, b = 1; for (const t of tops) { const g = Math.exp(-((i - t.x) ** 2 + (j - t.y) ** 2) / (2 * (t.r * 0.55 * N) ** 2)) * 6, want = (t.h * all) / (t.m || 1); a += g * clamp(want, 0.4, 2.2); b += g; } return Math.max(0, (z.d[j * z.w + i] * a) / b); });
  const hi = z.range()[1], H = Math.round((points - 1) / shape) + 1, sea = ring || island ? sweep(resize(blur(dry, 1), points, H).map((v) => (v > 0.5 ? 0 : 1)), tops.map((t) => [Math.round((t.x / N) * (points - 1)), Math.round((t.y / (z.h - 1)) * (H - 1))])) : null, fine = noise(seed + 21); let out = resize(z, points, H).map((v) => Math.max(0, v / hi) * top);
  out = Grid.from(points, H, (i, j) => { const v = out.d[j * points + i]; return v + top * 0.006 * clamp(v / top / 0.12) * fine(i / 7, j / 7, 3); }); if (sea) out = out.map((v, k) => (sea.d[k] ? 0 : Math.max(v, 1)));
  const km = [I.width ?? 30, (I.width ?? 30) / shape], back = (t) => [(t.x / (z.w - 1)) * 100, (t.y / (z.h - 1)) * 100], water = [];
  for (const [k, l] of L2.entries()) { const r = [], cx = l.x * 100, cy = l.y * shape * 100; for (let a = 0; a < 48; a++) { const t = (a / 48) * Math.PI * 2, q = l.r * 100 * (1 + 0.28 * n(Math.cos(t) * 1.7 + k * 9, Math.sin(t) * 1.7, 2)); r.push([cx + Math.cos(t) * q * 1.25, cy + Math.sin(t) * q * shape * 0.85]); } water.push({ name: lakes[k].name, rings: [r], holes: [] }); const level = out.uv(cx / 100, cy / 100); for (let j = 0; j < H; j++) for (let i = 0; i < points; i++) { const d = Math.hypot(((i / (points - 1)) * 100 - cx) / 1.25, ((j / (H - 1)) * 100 - cy) / shape / 0.85) / (l.r * 100); if (d < 2.2) { const q = j * points + i; out.d[q] = lerp(level, out.d[q], ease((d - 1.1) / 1.1)); } } }
  return { h: out, sea, km, map: { peaks: peaks.map((p, i) => ({ name: p.name ?? "", ele: p.height, at: back(tops[i]), known: true })).filter((p) => p.name), water, words: words.map((q) => ({ ...q })) } };
}

/** An islet of a few steps across stands in the sea like a stump, so it goes under, unless a peak was asked for on it. */
export function sweep(sea, keep = [], least = 0.004) {
  const { w, h } = sea, id = new Int32Array(w * h).fill(-1), size = []; for (let k = 0; k < w * h; k++) { if (sea.d[k] > 0.5 || id[k] >= 0) continue; const n = size.length, a = [k]; id[k] = n; size.push(0); for (let q; (q = a.pop()) !== undefined;) { size[n]++; const i = q % w; for (const r of [i ? q - 1 : -1, i < w - 1 ? q + 1 : -1, q - w, q + w]) if (r >= 0 && r < w * h && id[r] < 0 && sea.d[r] <= 0.5) { id[r] = n; a.push(r); } } }
  const held = new Set(keep.map(([i, j]) => id[j * w + i])); return sea.map((v, k) => (id[k] >= 0 && size[id[k]] < w * h * least && !held.has(id[k]) ? 1 : v));
}

/** The land from a grey picture: black is low, white is high. */
export function fromPicture(P, points, shape, run) {
  const H = Math.round((points - 1) / shape) + 1, px = run("ffmpeg", ["-v", "error", "-nostdin", "-i", P.picture, "-vf", `scale=${points}:${H}:force_original_aspect_ratio=increase:flags=lanczos,crop=${points}:${H},format=gray16le`, "-frames:v", "1", "-f", "rawvideo", "-"], { maxBuffer: 1 << 28 }), lo = P.low ?? 0, hi = P.high ?? 1000, h = blur(Grid.from(points, H, (i, j) => px.readUInt16LE((j * points + i) * 2) / 65535), 1.6), cut = P.sea ?? 0;
  const sea = cut > 0 ? h.map((v) => (v <= cut ? 1 : 0)) : null, out = h.map((v) => (v <= cut ? 0 : lerp(lo, hi, (v - cut) / (1 - cut)))); return { h: out, sea, km: [P.width ?? 30, (P.width ?? 30) / shape], map: {} };
}
